import { degrees, PDFDocument } from "pdf-lib";
import { sanitizeFileName } from "@/lib/utils";

export type PageRotation = 0 | 90 | 180 | 270;

export interface OrganizePageOperation {
  /** 1-based page number from the source PDF. */
  originalPageNumber: number;
  /** Additional clockwise rotation delta in degrees. */
  rotationDelta: PageRotation;
}

export interface OrganizeProgress {
  percent: number;
  currentPage: number;
  totalPages: number;
  message: string;
}

export interface OrganizePdfOptions {
  pages: OrganizePageOperation[];
  outputFileName?: string;
  onProgress?: (progress: OrganizeProgress) => void;
}

export interface OrganizePdfResult {
  blob: Blob;
  fileName: string;
  fileSize: number;
  pageCount: number;
  originalPageCount: number;
  deletedCount: number;
  rotatedCount: number;
}

function isEncryptedPdfError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  return message.includes("encrypt") || message.includes("password");
}

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function toSafeUint8Array(source: Uint8Array): Uint8Array<ArrayBuffer> {
  const safe = new Uint8Array(source.byteLength);
  safe.set(source);
  return safe;
}

/**
 * Normalize any degree angle to 0, 90, 180, or 270.
 */
export function normalizeRotation(angle: number): PageRotation {
  const normalized = ((Math.round(angle) % 360) + 360) % 360;
  if (normalized === 90 || normalized === 180 || normalized === 270) {
    return normalized;
  }
  return 0;
}

/**
 * Reorder, rotate, and remove pages from a PDF strictly in the browser using pdf-lib.
 */
export async function organizePdfFile(
  file: File,
  options: OrganizePdfOptions
): Promise<OrganizePdfResult> {
  const { pages, outputFileName, onProgress } = options;

  if (!Array.isArray(pages) || pages.length === 0) {
    throw new Error("Keep at least 1 page to save the organized PDF.");
  }

  try {
    onProgress?.({
      percent: 8,
      currentPage: 0,
      totalPages: pages.length,
      message: "Reading source PDF…",
    });

    await yieldToBrowser();

    let sourcePdf: PDFDocument;
    try {
      const buffer = await file.arrayBuffer();
      sourcePdf = await PDFDocument.load(buffer, {
        ignoreEncryption: false,
      });
    } catch (error) {
      if (isEncryptedPdfError(error)) {
        throw new Error(
          `"${file.name}" is password-protected and cannot be organized.`
        );
      }
      throw new Error(`"${file.name}" does not appear to be a valid PDF file.`);
    }

    const originalPageCount = sourcePdf.getPageCount();
    const outDoc = await PDFDocument.create();
    const indices = pages.map((op) => {
      if (
        op.originalPageNumber < 1 ||
        op.originalPageNumber > originalPageCount
      ) {
        throw new Error(
          `Page ${op.originalPageNumber} is out of bounds (1–${originalPageCount}).`
        );
      }
      return op.originalPageNumber - 1;
    });

    onProgress?.({
      percent: 30,
      currentPage: 0,
      totalPages: pages.length,
      message: "Applying page order and rotations…",
    });

    await yieldToBrowser();

    const copiedPages = await outDoc.copyPages(sourcePdf, indices);
    let rotatedCount = 0;

    for (let i = 0; i < copiedPages.length; i++) {
      const page = copiedPages[i];
      const operation = pages[i];

      if (operation.rotationDelta !== 0) {
        const currentAngle = page.getRotation().angle;
        const nextAngle = normalizeRotation(
          currentAngle + operation.rotationDelta
        );
        page.setRotation(degrees(nextAngle));
        rotatedCount += 1;
      }

      outDoc.addPage(page);

      if (i % 10 === 0) {
        onProgress?.({
          percent: 35 + Math.round(((i + 1) / copiedPages.length) * 50),
          currentPage: i + 1,
          totalPages: copiedPages.length,
          message: `Updating page ${i + 1} of ${copiedPages.length}…`,
        });
      }
    }

    const now = new Date();
    outDoc.setProducer("LocalPDF (Client-Side)");
    outDoc.setCreator("LocalPDF");
    outDoc.setCreationDate(now);
    outDoc.setModificationDate(now);

    onProgress?.({
      percent: 90,
      currentPage: copiedPages.length,
      totalPages: copiedPages.length,
      message: "Finalizing organized PDF…",
    });

    await yieldToBrowser();

    const safeBytes = toSafeUint8Array(await outDoc.save());
    const blob = new Blob([safeBytes], { type: "application/pdf" });
    const baseName = sanitizeFileName(outputFileName?.trim() || file.name);
    const fileName = `${baseName}.pdf`;

    onProgress?.({
      percent: 100,
      currentPage: copiedPages.length,
      totalPages: copiedPages.length,
      message: "Done!",
    });

    return {
      blob,
      fileName,
      fileSize: blob.size,
      pageCount: copiedPages.length,
      originalPageCount,
      deletedCount: Math.max(0, originalPageCount - copiedPages.length),
      rotatedCount,
    };
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error("An unexpected error occurred while organizing your PDF.");
  }
}

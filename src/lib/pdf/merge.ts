import { PDFDocument } from "pdf-lib";
import { sanitizeFileName } from "@/lib/utils";

export interface MergeProgress {
  percent: number;
  currentFileIndex: number;
  totalFiles: number;
  message: string;
}

export interface MergePdfOptions {
  /** Desired output filename (extension optional; ".pdf" is enforced). */
  outputFileName?: string;
  /** Optional progress callback invoked throughout client-side merging. */
  onProgress?: (progress: MergeProgress) => void;
}

export interface MergePdfResult {
  bytes: Uint8Array;
  blob: Blob;
  fileName: string;
  fileSize: number;
  totalPages: number;
  mergedFileCount: number;
}

function isEncryptedPdfError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  return message.includes("encrypt") || message.includes("password");
}

function formatPdfLoadError(fileName: string, error: unknown): Error {
  if (isEncryptedPdfError(error)) {
    return new Error(
      `"${fileName}" is password-protected and cannot be merged.`
    );
  }
  return new Error(`"${fileName}" does not appear to be a valid PDF file.`);
}

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * Load a PDF file strictly in the browser to determine its page count
 * and verify it is readable and unencrypted.
 */
export async function getPdfPageCount(file: File): Promise<number> {
  try {
    const buffer = await file.arrayBuffer();
    const pdfDoc = await PDFDocument.load(buffer, {
      ignoreEncryption: false,
    });
    return pdfDoc.getPageCount();
  } catch (error) {
    throw formatPdfLoadError(file.name, error);
  }
}

/**
 * Merge multiple PDF files in the provided order using pdf-lib.
 * Runs 100% client-side with zero network requests.
 */
export async function mergePdfFiles(
  files: File[],
  options: MergePdfOptions = {}
): Promise<MergePdfResult> {
  const { outputFileName = "merged", onProgress } = options;

  if (!Array.isArray(files) || files.length < 2) {
    throw new Error("Please select at least 2 PDF files to merge.");
  }

  try {
    const totalFiles = files.length;

    onProgress?.({
      percent: 5,
      currentFileIndex: 0,
      totalFiles,
      message: "Preparing merged document…",
    });

    const mergedPdf = await PDFDocument.create();
    let totalPages = 0;

    for (let i = 0; i < totalFiles; i++) {
      const file = files[i];
      const fileNumber = i + 1;

      await yieldToBrowser();

      const progressBase = 5 + Math.round((i / totalFiles) * 80);
      onProgress?.({
        percent: progressBase,
        currentFileIndex: fileNumber,
        totalFiles,
        message: `Merging file ${fileNumber} of ${totalFiles}: ${file.name}`,
      });

      let sourcePdf: PDFDocument;
      try {
        const buffer = await file.arrayBuffer();
        sourcePdf = await PDFDocument.load(buffer, {
          ignoreEncryption: false,
        });
      } catch (error) {
        throw formatPdfLoadError(file.name, error);
      }

      const pageIndices = sourcePdf.getPageIndices();
      if (pageIndices.length === 0) {
        throw new Error(`"${file.name}" contains no readable pages.`);
      }

      try {
        const copiedPages = await mergedPdf.copyPages(sourcePdf, pageIndices);
        for (const page of copiedPages) {
          mergedPdf.addPage(page);
        }
        totalPages += copiedPages.length;
      } catch {
        throw new Error(
          `Failed while copying pages from "${file.name}". Please check that the PDF is not corrupted.`
        );
      }

      const progressDone = 5 + Math.round((fileNumber / totalFiles) * 80);
      onProgress?.({
        percent: progressDone,
        currentFileIndex: fileNumber,
        totalFiles,
        message: `Added ${pageIndices.length} ${
          pageIndices.length === 1 ? "page" : "pages"
        } from ${file.name}`,
      });
    }

    const now = new Date();
    mergedPdf.setProducer("LocalPDF (Client-Side)");
    mergedPdf.setCreator("LocalPDF");
    mergedPdf.setCreationDate(now);
    mergedPdf.setModificationDate(now);

    onProgress?.({
      percent: 92,
      currentFileIndex: totalFiles,
      totalFiles,
      message: "Finalizing merged PDF…",
    });

    await yieldToBrowser();

    const rawBytes = await mergedPdf.save();

    // Copy into a freshly allocated ArrayBuffer-backed Uint8Array so TypeScript 5.8
    // BlobPart strictness passes cleanly without unsafe type assertions.
    const safeBytes = new Uint8Array(rawBytes.byteLength);
    safeBytes.set(rawBytes);

    const blob = new Blob([safeBytes], { type: "application/pdf" });
    const safeStem = sanitizeFileName(outputFileName);
    const fileName = `${safeStem}.pdf`;

    onProgress?.({
      percent: 100,
      currentFileIndex: totalFiles,
      totalFiles,
      message: "Merge complete!",
    });

    return {
      bytes: safeBytes,
      blob,
      fileName,
      fileSize: blob.size,
      totalPages,
      mergedFileCount: totalFiles,
    };
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error("An unexpected error occurred while merging your PDFs.");
  }
}

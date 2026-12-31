import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { sanitizeFileName } from "@/lib/utils";

export type SplitMode = "ranges" | "every-page";

export interface PageRange {
  start: number;
  end: number;
}

export interface ParsedRangeResult {
  ranges: PageRange[];
  /** Sorted, deduplicated 1-based page numbers selected by the ranges. */
  selectedPages: number[];
  error: string | null;
}

export interface SplitProgress {
  percent: number;
  currentItem: number;
  totalItems: number;
  message: string;
}

export interface SplitPdfOptions {
  mode: SplitMode;
  /** Comma-separated page ranges (e.g. "1-3, 5, 8-10"). Required when mode === "ranges". */
  rangeExpression?: string;
  /** When true (default), combine all extracted ranges into a single PDF file. */
  mergeRanges?: boolean;
  /** Output base filename (extension is added automatically). */
  outputBaseName?: string;
  /** Progress callback invoked throughout client-side splitting. */
  onProgress?: (progress: SplitProgress) => void;
}

export interface SplitPdfResult {
  blob: Blob;
  fileName: string;
  fileSize: number;
  isZip: boolean;
  outputFileCount: number;
  extractedPageCount: number;
}

interface PlannedOutput {
  fileName: string;
  /** 1-based page numbers to include in order. */
  pages: number[];
}

function isEncryptedPdfError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  return message.includes("encrypt") || message.includes("password");
}

function formatPdfLoadError(fileName: string, error: unknown): Error {
  if (isEncryptedPdfError(error)) {
    return new Error(
      `"${fileName}" is password-protected and cannot be split.`
    );
  }
  return new Error(`"${fileName}" does not appear to be a valid PDF file.`);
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
 * Parse a human-friendly range string like "1-3, 5, 8-10" against totalPages.
 */
export function parsePageRanges(
  expression: string,
  totalPages: number
): ParsedRangeResult {
  if (!Number.isInteger(totalPages) || totalPages < 1) {
    return { ranges: [], selectedPages: [], error: "No readable pages found." };
  }

  const trimmed = expression.trim();
  if (!trimmed) {
    return {
      ranges: [],
      selectedPages: [],
      error: "Enter at least one page or range (e.g. 1-3, 5).",
    };
  }

  const tokens = trimmed
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (tokens.length === 0) {
    return {
      ranges: [],
      selectedPages: [],
      error: "Enter at least one page or range (e.g. 1-3, 5).",
    };
  }

  const ranges: PageRange[] = [];
  const selectedSet = new Set<number>();

  for (const token of tokens) {
    const singleMatch = /^(\d+)$/.exec(token);
    if (singleMatch) {
      const page = Number(singleMatch[1]);
      if (page < 1 || page > totalPages) {
        return {
          ranges: [],
          selectedPages: [],
          error: `Page ${page} is out of range (1–${totalPages}).`,
        };
      }
      ranges.push({ start: page, end: page });
      selectedSet.add(page);
      continue;
    }

    const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(token);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);

      if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
        return {
          ranges: [],
          selectedPages: [],
          error: `Range "${token}" is out of bounds (1–${totalPages}).`,
        };
      }
      if (start > end) {
        return {
          ranges: [],
          selectedPages: [],
          error: `Invalid range "${token}". Start page must be ≤ end page.`,
        };
      }

      ranges.push({ start, end });
      for (let p = start; p <= end; p++) {
        selectedSet.add(p);
      }
      continue;
    }

    return {
      ranges: [],
      selectedPages: [],
      error: `Invalid token "${token}". Use formats like 1-3, 5, 8-10.`,
    };
  }

  const selectedPages = Array.from(selectedSet).sort((a, b) => a - b);

  return {
    ranges,
    selectedPages,
    error: null,
  };
}

/**
 * Convert a list of 1-based page numbers into a compact range expression (e.g. "1-3, 5, 7-8").
 */
export function formatPagesToRangeExpression(pages: number[]): string {
  const uniqueSorted = Array.from(
    new Set(pages.filter((page) => Number.isInteger(page) && page >= 1))
  ).sort((a, b) => a - b);

  if (uniqueSorted.length === 0) return "";

  const parts: string[] = [];
  let rangeStart = uniqueSorted[0];
  let rangeEnd = uniqueSorted[0];

  for (let i = 1; i < uniqueSorted.length; i++) {
    const current = uniqueSorted[i];
    if (current === rangeEnd + 1) {
      rangeEnd = current;
    } else {
      parts.push(
        rangeStart === rangeEnd ? `${rangeStart}` : `${rangeStart}-${rangeEnd}`
      );
      rangeStart = current;
      rangeEnd = current;
    }
  }

  parts.push(
    rangeStart === rangeEnd ? `${rangeStart}` : `${rangeStart}-${rangeEnd}`
  );

  return parts.join(", ");
}

/**
 * Validate a PDF file client-side with pdf-lib and return its page count.
 */
export async function inspectPdfForSplit(
  file: File
): Promise<{ pageCount: number }> {
  try {
    const buffer = await file.arrayBuffer();
    const pdfDoc = await PDFDocument.load(buffer, {
      ignoreEncryption: false,
    });
    const pageCount = pdfDoc.getPageCount();
    if (pageCount < 1) {
      throw new Error(`"${file.name}" contains no readable pages.`);
    }
    return { pageCount };
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("contains no readable pages")
    ) {
      throw error;
    }
    throw formatPdfLoadError(file.name, error);
  }
}

function buildPlannedOutputs(
  mode: SplitMode,
  totalPages: number,
  baseName: string,
  rangeExpression: string,
  mergeRanges: boolean
): PlannedOutput[] {
  if (mode === "every-page") {
    const padLength = Math.max(2, String(totalPages).length);
    return Array.from({ length: totalPages }, (_, index) => {
      const pageNum = index + 1;
      return {
        fileName: `${baseName}_page-${String(pageNum).padStart(padLength, "0")}.pdf`,
        pages: [pageNum],
      };
    });
  }

  const parsed = parsePageRanges(rangeExpression, totalPages);
  if (parsed.error) {
    throw new Error(parsed.error);
  }

  if (mergeRanges || parsed.ranges.length === 1) {
    const combinedPages: number[] = [];
    for (const range of parsed.ranges) {
      for (let p = range.start; p <= range.end; p++) {
        combinedPages.push(p);
      }
    }

    const suffix =
      parsed.ranges.length === 1
        ? parsed.ranges[0].start === parsed.ranges[0].end
          ? `page-${parsed.ranges[0].start}`
          : `pages-${parsed.ranges[0].start}-${parsed.ranges[0].end}`
        : "extracted";

    return [
      {
        fileName: `${baseName}_${suffix}.pdf`,
        pages: combinedPages,
      },
    ];
  }

  return parsed.ranges.map((range) => {
    const pages: number[] = [];
    for (let p = range.start; p <= range.end; p++) {
      pages.push(p);
    }
    const label =
      range.start === range.end
        ? `page-${range.start}`
        : `pages-${range.start}-${range.end}`;
    return {
      fileName: `${baseName}_${label}.pdf`,
      pages,
    };
  });
}

/**
 * Split or extract pages from a PDF file strictly in the browser.
 * Outputs a single PDF when 1 file is produced, or a ZIP archive for multiple files.
 */
export async function splitPdfFile(
  file: File,
  options: SplitPdfOptions
): Promise<SplitPdfResult> {
  const {
    mode,
    rangeExpression = "",
    mergeRanges = true,
    outputBaseName,
    onProgress,
  } = options;

  try {
    const baseName = sanitizeFileName(outputBaseName?.trim() || file.name);

    onProgress?.({
      percent: 5,
      currentItem: 0,
      totalItems: 1,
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
      throw formatPdfLoadError(file.name, error);
    }

    const totalPages = sourcePdf.getPageCount();
    const plannedOutputs = buildPlannedOutputs(
      mode,
      totalPages,
      baseName,
      rangeExpression,
      mergeRanges
    );

    if (plannedOutputs.length === 0) {
      throw new Error("No pages selected to extract.");
    }

    const totalOutputs = plannedOutputs.length;
    const now = new Date();
    const extractedPageCount = plannedOutputs.reduce(
      (sum, item) => sum + item.pages.length,
      0
    );

    // Single PDF output path (no ZIP overhead).
    if (totalOutputs === 1) {
      const target = plannedOutputs[0];
      onProgress?.({
        percent: 35,
        currentItem: 1,
        totalItems: 1,
        message: `Extracting ${target.pages.length} ${
          target.pages.length === 1 ? "page" : "pages"
        }…`,
      });

      await yieldToBrowser();

      const outDoc = await PDFDocument.create();
      const zeroBasedIndices = target.pages.map((p) => p - 1);
      const copiedPages = await outDoc.copyPages(sourcePdf, zeroBasedIndices);
      for (const page of copiedPages) {
        outDoc.addPage(page);
      }

      outDoc.setProducer("LocalPDF (Client-Side)");
      outDoc.setCreator("LocalPDF");
      outDoc.setCreationDate(now);
      outDoc.setModificationDate(now);

      onProgress?.({
        percent: 85,
        currentItem: 1,
        totalItems: 1,
        message: "Finalizing PDF file…",
      });

      await yieldToBrowser();

      const safeBytes = toSafeUint8Array(await outDoc.save());
      const blob = new Blob([safeBytes], { type: "application/pdf" });

      onProgress?.({
        percent: 100,
        currentItem: 1,
        totalItems: 1,
        message: "Extraction complete!",
      });

      return {
        blob,
        fileName: target.fileName,
        fileSize: blob.size,
        isZip: false,
        outputFileCount: 1,
        extractedPageCount,
      };
    }

    // Multiple PDF outputs → package neatly into a ZIP archive.
    const zip = new JSZip();
    const usedNames = new Map<string, number>();

    for (let i = 0; i < totalOutputs; i++) {
      const target = plannedOutputs[i];
      const itemNumber = i + 1;

      await yieldToBrowser();

      const progress = 10 + Math.round((i / totalOutputs) * 72);
      onProgress?.({
        percent: progress,
        currentItem: itemNumber,
        totalItems: totalOutputs,
        message: `Creating file ${itemNumber} of ${totalOutputs}…`,
      });

      const outDoc = await PDFDocument.create();
      const zeroBasedIndices = target.pages.map((p) => p - 1);
      const copiedPages = await outDoc.copyPages(sourcePdf, zeroBasedIndices);
      for (const page of copiedPages) {
        outDoc.addPage(page);
      }

      outDoc.setProducer("LocalPDF (Client-Side)");
      outDoc.setCreator("LocalPDF");
      outDoc.setCreationDate(now);
      outDoc.setModificationDate(now);

      const bytes = await outDoc.save();

      // Deduplicate filenames if the user entered identical ranges (e.g. "1-2, 1-2").
      const seenCount = usedNames.get(target.fileName) ?? 0;
      usedNames.set(target.fileName, seenCount + 1);
      const uniqueName =
        seenCount === 0
          ? target.fileName
          : target.fileName.replace(/\.pdf$/i, `_${seenCount + 1}.pdf`);

      zip.file(uniqueName, bytes);
    }

    onProgress?.({
      percent: 85,
      currentItem: totalOutputs,
      totalItems: totalOutputs,
      message: "Packaging ZIP archive…",
    });

    const zipBytes = await zip.generateAsync(
      {
        type: "uint8array",
        compression: "DEFLATE",
        compressionOptions: { level: 6 },
      },
      (metadata) => {
        const zipPercent = 85 + Math.round((metadata.percent / 100) * 14);
        onProgress?.({
          percent: Math.min(99, zipPercent),
          currentItem: totalOutputs,
          totalItems: totalOutputs,
          message: "Compressing ZIP archive…",
        });
      }
    );

    const safeZipBytes = toSafeUint8Array(zipBytes);
    const zipBlob = new Blob([safeZipBytes], { type: "application/zip" });
    const zipFileName = `${baseName}_split.zip`;

    onProgress?.({
      percent: 100,
      currentItem: totalOutputs,
      totalItems: totalOutputs,
      message: "Split complete!",
    });

    return {
      blob: zipBlob,
      fileName: zipFileName,
      fileSize: zipBlob.size,
      isZip: true,
      outputFileCount: totalOutputs,
      extractedPageCount,
    };
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error("An unexpected error occurred while splitting your PDF.");
  }
}

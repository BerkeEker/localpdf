import JSZip from "jszip";
import { releaseCanvas } from "@/hooks/useObjectUrl";
import {
  disposePdfJsDocument,
  loadPdfJsDocument,
  type PdfJsDocument,
} from "@/lib/pdf/pdfjs-client";
import { sanitizeFileName } from "@/lib/utils";

export type ImageOutputFormat = "jpeg" | "png";
export type ImageQualityPreset = "standard" | "high" | "ultra";

export interface PdfToImagesProgress {
  percent: number;
  currentPage: number;
  totalPages: number;
  message: string;
}

export interface PdfToImagesOptions {
  format: ImageOutputFormat;
  quality: ImageQualityPreset;
  /** 1-based page numbers to render. */
  selectedPages: number[];
  outputBaseName?: string;
  onProgress?: (progress: PdfToImagesProgress) => void;
}

export interface PdfToImagesResult {
  blob: Blob;
  fileName: string;
  fileSize: number;
  isZip: boolean;
  imageCount: number;
}

const SCALE_BY_QUALITY: Record<ImageQualityPreset, number> = {
  standard: 1.5,
  high: 2,
  ultra: 3,
};

const JPEG_QUALITY_BY_PRESET: Record<ImageQualityPreset, number> = {
  standard: 0.82,
  high: 0.92,
  ultra: 0.96,
};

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

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Failed to encode rendered PDF page as an image."));
        }
      },
      mimeType,
      quality
    );
  });
}

/**
 * Render selected PDF pages as crisp JPG or PNG images strictly in the browser.
 * Returns a single image blob for 1 page, or a ZIP archive for multiple pages.
 */
export async function convertPdfToImages(
  file: File,
  options: PdfToImagesOptions
): Promise<PdfToImagesResult> {
  const {
    format,
    quality,
    selectedPages,
    outputBaseName,
    onProgress,
  } = options;

  const uniquePages = Array.from(
    new Set(selectedPages.filter((p) => Number.isInteger(p) && p >= 1))
  ).sort((a, b) => a - b);

  if (uniquePages.length === 0) {
    throw new Error("Please select at least 1 page to convert.");
  }

  let pdfDoc: PdfJsDocument | null = null;
  const canvas = document.createElement("canvas");

  try {
    const baseName = sanitizeFileName(outputBaseName?.trim() || file.name);
    const mimeType = format === "png" ? "image/png" : "image/jpeg";
    const extension = format === "png" ? "png" : "jpg";
    const scale = SCALE_BY_QUALITY[quality];
    const jpegQuality =
      format === "jpeg" ? JPEG_QUALITY_BY_PRESET[quality] : undefined;

    onProgress?.({
      percent: 5,
      currentPage: 0,
      totalPages: uniquePages.length,
      message: "Loading PDF document…",
    });

    pdfDoc = await loadPdfJsDocument(file);
    const docPageCount = pdfDoc.numPages;

    const validPages = uniquePages.filter((pageNum) => pageNum <= docPageCount);
    if (validPages.length === 0) {
      throw new Error("No valid pages found to convert.");
    }

    const total = validPages.length;
    const padLength = Math.max(2, String(docPageCount).length);
    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Canvas 2D context is not available in this browser.");
    }

    // Single image output (skip ZIP overhead)
    if (total === 1) {
      const pageNum = validPages[0];
      onProgress?.({
        percent: 40,
        currentPage: 1,
        totalPages: 1,
        message: `Rendering page ${pageNum}…`,
      });

      await yieldToBrowser();

      const page = await pdfDoc.getPage(pageNum);
      try {
        const viewport = page.getViewport({ scale });
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));

        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvasContext: context,
          canvas,
          viewport,
        }).promise;
      } finally {
        if (typeof page.cleanup === "function") {
          page.cleanup();
        }
      }

      const imageBlob = await canvasToBlob(canvas, mimeType, jpegQuality);
      const fileName = `${baseName}_page-${String(pageNum).padStart(padLength, "0")}.${extension}`;

      onProgress?.({
        percent: 100,
        currentPage: 1,
        totalPages: 1,
        message: "Conversion complete!",
      });

      return {
        blob: imageBlob,
        fileName,
        fileSize: imageBlob.size,
        isZip: false,
        imageCount: 1,
      };
    }

    // Multiple images → package into a fast uncompressed ZIP archive
    const zip = new JSZip();

    for (let i = 0; i < total; i++) {
      const pageNum = validPages[i];
      const current = i + 1;

      await yieldToBrowser();

      onProgress?.({
        percent: 8 + Math.round((i / total) * 76),
        currentPage: current,
        totalPages: total,
        message: `Rendering page ${pageNum} (${current} of ${total})…`,
      });

      const page = await pdfDoc.getPage(pageNum);
      try {
        const viewport = page.getViewport({ scale });
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));

        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvasContext: context,
          canvas,
          viewport,
        }).promise;
      } finally {
        if (typeof page.cleanup === "function") {
          page.cleanup();
        }
      }

      const imageBlob = await canvasToBlob(canvas, mimeType, jpegQuality);
      const imageBytes = new Uint8Array(await imageBlob.arrayBuffer());
      const entryName = `${baseName}_page-${String(pageNum).padStart(padLength, "0")}.${extension}`;
      zip.file(entryName, imageBytes);
    }

    onProgress?.({
      percent: 86,
      currentPage: total,
      totalPages: total,
      message: "Packaging images into ZIP…",
    });

    const zipBytes = await zip.generateAsync(
      {
        type: "uint8array",
        compression: "STORE",
      },
      (metadata) => {
        const zipPercent = 86 + Math.round((metadata.percent / 100) * 13);
        onProgress?.({
          percent: Math.min(99, zipPercent),
          currentPage: total,
          totalPages: total,
          message: "Packaging images into ZIP…",
        });
      }
    );

    const safeZipBytes = toSafeUint8Array(zipBytes);
    const zipBlob = new Blob([safeZipBytes], { type: "application/zip" });
    const zipFileName = `${baseName}_images.zip`;

    onProgress?.({
      percent: 100,
      currentPage: total,
      totalPages: total,
      message: "Conversion complete!",
    });

    return {
      blob: zipBlob,
      fileName: zipFileName,
      fileSize: zipBlob.size,
      isZip: true,
      imageCount: total,
    };
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error(
      "An unexpected error occurred while converting your PDF to images."
    );
  } finally {
    releaseCanvas(canvas);
    await disposePdfJsDocument(pdfDoc);
  }
}

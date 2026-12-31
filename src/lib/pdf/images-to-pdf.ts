import { PDFDocument, type PDFImage } from "pdf-lib";
import { releaseCanvas } from "@/hooks/useObjectUrl";
import { sanitizeFileName } from "@/lib/utils";

export type PageSizeOption = "a4" | "letter" | "fit";
export type PageOrientation = "auto" | "portrait" | "landscape";
export type PageMarginOption = "none" | "small" | "medium" | "large";

export interface ImagesToPdfProgress {
  percent: number;
  currentImage: number;
  totalImages: number;
  message: string;
}

export interface ImagesToPdfOptions {
  pageSize: PageSizeOption;
  orientation: PageOrientation;
  margin: PageMarginOption;
  outputFileName?: string;
  onProgress?: (progress: ImagesToPdfProgress) => void;
}

export interface ImagesToPdfResult {
  blob: Blob;
  fileName: string;
  fileSize: number;
  pageCount: number;
}

// Standard PDF dimensions in points (1 pt = 1/72 inch)
const PAGE_SIZES: Record<Exclude<PageSizeOption, "fit">, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

const MARGIN_POINTS: Record<PageMarginOption, number> = {
  none: 0,
  small: 20,
  medium: 40,
  large: 64,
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

/**
 * Fallback decoder for PNG/JPEG variants (e.g. EXIF-rotated or progressive JPEGs)
 * that pdf-lib cannot embed directly. Converts via browser canvas to standard PNG bytes.
 */
async function transcodeImageToPngBytes(file: File): Promise<Uint8Array> {
  if (typeof document === "undefined") {
    throw new Error(`Could not decode "${file.name}".`);
  }

  const objectUrl = URL.createObjectURL(file);
  const canvas = document.createElement("canvas");

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () =>
        reject(new Error(`"${file.name}" could not be loaded as an image.`));
      element.src = objectUrl;
    });

    const width = Math.max(1, img.naturalWidth || img.width);
    const height = Math.max(1, img.naturalHeight || img.height);
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error(`Failed to initialize canvas for "${file.name}".`);
    }

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error(`Failed to convert "${file.name}" to PNG.`));
          }
        },
        "image/png",
        1
      );
    });

    return new Uint8Array(await pngBlob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(objectUrl);
    releaseCanvas(canvas);
  }
}

async function embedImageFile(
  pdfDoc: PDFDocument,
  file: File
): Promise<PDFImage> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const lowerName = file.name.toLowerCase();
  const isPng = file.type === "image/png" || lowerName.endsWith(".png");
  const isJpeg =
    file.type === "image/jpeg" ||
    file.type === "image/jpg" ||
    lowerName.endsWith(".jpg") ||
    lowerName.endsWith(".jpeg");

  try {
    if (isPng) {
      return await pdfDoc.embedPng(bytes);
    }
    if (isJpeg) {
      return await pdfDoc.embedJpg(bytes);
    }
  } catch {
    // Fall through to canvas PNG transcoding for unsupported sub-formats.
  }

  const fallbackPngBytes = await transcodeImageToPngBytes(file);
  return pdfDoc.embedPng(fallbackPngBytes);
}

/**
 * Convert one or more JPG/PNG image files into a single PDF document client-side.
 */
export async function convertImagesToPdf(
  files: File[],
  options: ImagesToPdfOptions
): Promise<ImagesToPdfResult> {
  const {
    pageSize = "a4",
    orientation = "auto",
    margin = "small",
    outputFileName = "images",
    onProgress,
  } = options;

  if (!Array.isArray(files) || files.length === 0) {
    throw new Error("Please select at least 1 image file.");
  }

  try {
    const totalImages = files.length;
    const marginPt = MARGIN_POINTS[margin];

    onProgress?.({
      percent: 5,
      currentImage: 0,
      totalImages,
      message: "Preparing PDF document…",
    });

    const pdfDoc = await PDFDocument.create();

    for (let i = 0; i < totalImages; i++) {
      const file = files[i];
      const imageNumber = i + 1;

      await yieldToBrowser();

      onProgress?.({
        percent: 5 + Math.round((i / totalImages) * 82),
        currentImage: imageNumber,
        totalImages,
        message: `Embedding image ${imageNumber} of ${totalImages}: ${file.name}`,
      });

      const embedded = await embedImageFile(pdfDoc, file);
      const imgWidth = embedded.width;
      const imgHeight = embedded.height;

      let pageWidth: number;
      let pageHeight: number;

      if (pageSize === "fit") {
        pageWidth = imgWidth + marginPt * 2;
        pageHeight = imgHeight + marginPt * 2;
      } else {
        const [shortSide, longSide] = PAGE_SIZES[pageSize];
        const useLandscape =
          orientation === "landscape" ||
          (orientation === "auto" && imgWidth > imgHeight);

        pageWidth = useLandscape ? longSide : shortSide;
        pageHeight = useLandscape ? shortSide : longSide;
      }

      const page = pdfDoc.addPage([pageWidth, pageHeight]);

      const availableWidth = Math.max(1, pageWidth - marginPt * 2);
      const availableHeight = Math.max(1, pageHeight - marginPt * 2);

      const scale = Math.min(
        availableWidth / Math.max(imgWidth, 1),
        availableHeight / Math.max(imgHeight, 1)
      );

      const drawWidth = imgWidth * scale;
      const drawHeight = imgHeight * scale;
      const x = (pageWidth - drawWidth) / 2;
      const y = (pageHeight - drawHeight) / 2;

      page.drawImage(embedded, {
        x,
        y,
        width: drawWidth,
        height: drawHeight,
      });
    }

    const now = new Date();
    pdfDoc.setProducer("LocalPDF (Client-Side)");
    pdfDoc.setCreator("LocalPDF");
    pdfDoc.setCreationDate(now);
    pdfDoc.setModificationDate(now);

    onProgress?.({
      percent: 92,
      currentImage: totalImages,
      totalImages,
      message: "Finalizing PDF file…",
    });

    await yieldToBrowser();

    const safeBytes = toSafeUint8Array(await pdfDoc.save());
    const blob = new Blob([safeBytes], { type: "application/pdf" });
    const fileName = `${sanitizeFileName(outputFileName)}.pdf`;

    onProgress?.({
      percent: 100,
      currentImage: totalImages,
      totalImages,
      message: "PDF created!",
    });

    return {
      blob,
      fileName,
      fileSize: blob.size,
      pageCount: totalImages,
    };
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error("An unexpected error occurred while creating your PDF.");
  }
}

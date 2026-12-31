export type PdfJsModule = typeof import("pdfjs-dist");
export type PdfJsDocument = Awaited<
  ReturnType<PdfJsModule["getDocument"]>["promise"]
>;

let pdfjsPromise: Promise<PdfJsModule> | null = null;

/**
 * Lazily load pdfjs-dist strictly in the browser and configure the local worker.
 * Dynamic import prevents Next.js SSR errors such as "DOMMatrix is not defined".
 */
export function getPdfJs(): Promise<PdfJsModule> {
  if (typeof window === "undefined") {
    throw new Error("pdfjs-dist can only be loaded in the browser.");
  }

  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return pdfjs;
    });
  }

  return pdfjsPromise;
}

function createAbortError(): Error {
  const error = new Error("PDF loading was aborted.");
  error.name = "AbortError";
  return error;
}

/**
 * Open a PDF File with pdfjs-dist for client-side thumbnail rendering or image export.
 * Uses a fresh Uint8Array copy so worker buffer transfers never affect other readers,
 * and supports an optional AbortSignal to destroy in-flight worker tasks on reset/unmount.
 */
export async function loadPdfJsDocument(
  file: File,
  signal?: AbortSignal
): Promise<PdfJsDocument> {
  if (signal?.aborted) {
    throw createAbortError();
  }

  const pdfjs = await getPdfJs();
  if (signal?.aborted) {
    throw createAbortError();
  }

  const buffer = await file.arrayBuffer();
  if (signal?.aborted) {
    throw createAbortError();
  }

  const data = new Uint8Array(buffer.byteLength);
  data.set(new Uint8Array(buffer));

  const loadingTask = pdfjs.getDocument({ data });

  const handleAbort = () => {
    void loadingTask.destroy();
  };

  signal?.addEventListener("abort", handleAbort, { once: true });

  try {
    return await loadingTask.promise;
  } finally {
    signal?.removeEventListener("abort", handleAbort);
  }
}

/**
 * Flush cached PDF.js page resources and terminate the document proxy safely.
 * Safe to call multiple times or with null/undefined references.
 */
export async function disposePdfJsDocument(
  doc: PdfJsDocument | null | undefined
): Promise<void> {
  if (!doc) return;

  try {
    if (typeof doc.cleanup === "function") {
      await doc.cleanup();
    }
  } catch {
    // Ignore cleanup errors if the document is already being torn down.
  }

  try {
    await doc.destroy();
  } catch {
    // Ignore duplicate destroy calls on unmounted components or StrictMode replays.
  }
}

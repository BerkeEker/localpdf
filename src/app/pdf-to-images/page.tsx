"use client";

import * as React from "react";
import { saveAs } from "file-saver";
import { Check, Images, Info } from "lucide-react";
import { FileDropzone } from "@/components/shared/FileDropzone";
import { PdfPageThumbnail } from "@/components/shared/PdfPageThumbnail";
import { ToolLayout } from "@/components/shared/ToolLayout";
import {
  convertPdfToImages,
  type ImageOutputFormat,
  type ImageQualityPreset,
  type PdfToImagesResult,
} from "@/lib/pdf/pdf-to-images";
import {
  disposePdfJsDocument,
  loadPdfJsDocument,
  type PdfJsDocument,
} from "@/lib/pdf/pdfjs-client";
import { inspectPdfForSplit } from "@/lib/pdf/split";
import { getToolBySlug } from "@/lib/tools-registry";
import { cn, formatFileSize, sanitizeFileName } from "@/lib/utils";
import type { ResultFileInfo, WorkflowStatus } from "@/types/tool";

const PDF_ACCEPT = {
  "application/pdf": [".pdf"],
} as const;

const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB

const QUALITY_OPTIONS: readonly {
  id: ImageQualityPreset;
  label: string;
  hint: string;
}[] = [
  { id: "standard", label: "Standard", hint: "1.5×" },
  { id: "high", label: "High", hint: "2×" },
  { id: "ultra", label: "Ultra", hint: "3×" },
] as const;

export default function PdfToImagesPage() {
  const tool = getToolBySlug("pdf-to-images");

  const [file, setFile] = React.useState<File | null>(null);
  const [pageCount, setPageCount] = React.useState<number>(0);
  const [pdfDoc, setPdfDoc] = React.useState<PdfJsDocument | null>(null);
  const [isLoadingFile, setIsLoadingFile] = React.useState<boolean>(false);

  const [selectedPages, setSelectedPages] = React.useState<number[]>([]);
  const [format, setFormat] = React.useState<ImageOutputFormat>("jpeg");
  const [quality, setQuality] = React.useState<ImageQualityPreset>("high");
  const [outputBaseName, setOutputBaseName] = React.useState<string>("");

  const [status, setStatus] = React.useState<WorkflowStatus>("idle");
  const [progress, setProgress] = React.useState<number>(0);
  const [processingLabel, setProcessingLabel] = React.useState<string>(
    "Rendering PDF pages…"
  );
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<PdfToImagesResult | null>(null);

  const sessionRef = React.useRef<number>(0);

  React.useEffect(() => {
    return () => {
      if (pdfDoc) {
        void disposePdfJsDocument(pdfDoc);
      }
    };
  }, [pdfDoc]);

  const selectedSet = React.useMemo(
    () => new Set<number>(selectedPages),
    [selectedPages]
  );

  const handleFilesAccepted = React.useCallback(async (acceptedFiles: File[]) => {
    const selectedFile = acceptedFiles[0];
    if (!selectedFile) return;

    const currentSession = ++sessionRef.current;

    setErrorMessage(null);
    setResult(null);
    setPdfDoc(null);
    setIsLoadingFile(true);
    setFile(selectedFile);
    setPageCount(0);
    setSelectedPages([]);
    setOutputBaseName(sanitizeFileName(selectedFile.name));
    setStatus("editing");

    try {
      const meta = await inspectPdfForSplit(selectedFile);
      if (sessionRef.current !== currentSession) return;

      setPageCount(meta.pageCount);
      setSelectedPages(
        Array.from({ length: meta.pageCount }, (_, idx) => idx + 1)
      );
      setIsLoadingFile(false);

      loadPdfJsDocument(selectedFile)
        .then((loadedDoc) => {
          if (sessionRef.current !== currentSession) {
            void disposePdfJsDocument(loadedDoc);
            return;
          }
          setPdfDoc(loadedDoc);
        })
        .catch(() => {
          // Graceful fallback cards remain visible inside PdfPageThumbnail.
        });
    } catch (error) {
      if (sessionRef.current !== currentSession) return;

      setFile(null);
      setPageCount(0);
      setSelectedPages([]);
      setIsLoadingFile(false);
      setStatus("idle");
      setErrorMessage(
        error instanceof Error
          ? error.message
          : `"${selectedFile.name}" could not be read.`
      );
    }
  }, []);

  const handleTogglePage = React.useCallback((pageNumber: number) => {
    setSelectedPages((prev) =>
      prev.includes(pageNumber)
        ? prev.filter((p) => p !== pageNumber)
        : [...prev, pageNumber].sort((a, b) => a - b)
    );
  }, []);

  const handleSelectAll = React.useCallback(() => {
    setSelectedPages(Array.from({ length: pageCount }, (_, idx) => idx + 1));
  }, [pageCount]);

  const handleClearSelection = React.useCallback(() => {
    setSelectedPages([]);
  }, []);

  const handleConvert = React.useCallback(async () => {
    if (!file || isLoadingFile || selectedPages.length === 0) return;

    const currentSession = sessionRef.current;
    setErrorMessage(null);
    setProgress(0);
    setProcessingLabel("Loading PDF document…");
    setStatus("processing");

    try {
      const output = await convertPdfToImages(file, {
        format,
        quality,
        selectedPages,
        outputBaseName,
        onProgress: (update) => {
          if (sessionRef.current !== currentSession) return;
          setProgress(update.percent);
          setProcessingLabel(update.message);
        },
      });

      if (sessionRef.current !== currentSession) return;

      setResult(output);
      setStatus("done");
      saveAs(output.blob, output.fileName);
    } catch (error) {
      if (sessionRef.current !== currentSession) return;

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to convert PDF pages to images."
      );
      setStatus("editing");
    }
  }, [file, format, isLoadingFile, outputBaseName, quality, selectedPages]);

  const handleDownload = React.useCallback(() => {
    if (!result) return;
    saveAs(result.blob, result.fileName);
  }, [result]);

  const handleReset = React.useCallback(() => {
    sessionRef.current += 1;
    setFile(null);
    setPageCount(0);
    setPdfDoc(null);
    setIsLoadingFile(false);
    setSelectedPages([]);
    setFormat("jpeg");
    setQuality("high");
    setOutputBaseName("");
    setStatus("idle");
    setProgress(0);
    setProcessingLabel("Rendering PDF pages…");
    setErrorMessage(null);
    setResult(null);
  }, []);

  const willProduceZip = selectedPages.length > 1;
  const outputExtension = willProduceZip
    ? ".zip"
    : format === "png"
      ? ".png"
      : ".jpg";

  const resultInfo: ResultFileInfo | null = result
    ? {
        fileName: result.fileName,
        fileSize: result.fileSize,
        itemCount: result.isZip ? result.imageCount : undefined,
        summary: result.isZip
          ? `Converted ${result.imageCount} PDF pages into ${format.toUpperCase()} images packaged in a ZIP. Your download should start automatically.`
          : `Converted 1 PDF page into a ${format.toUpperCase()} image. Your download should start automatically.`,
      }
    : null;

  const pageNumbers = React.useMemo(
    () => Array.from({ length: pageCount }, (_, idx) => idx + 1),
    [pageCount]
  );

  const toolbarContent = (
    <>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
        {file && (
          <span
            title={file.name}
            className="max-w-[220px] truncate font-bold text-slate-900 dark:text-white"
          >
            {file.name}
          </span>
        )}
        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
          &bull;
        </span>
        <span className="tabular-nums">
          {isLoadingFile
            ? "Reading PDF…"
            : `${selectedPages.length} of ${pageCount} selected`}
        </span>
        {file && (
          <>
            <span
              className="text-slate-300 dark:text-slate-700"
              aria-hidden="true"
            >
              &bull;
            </span>
            <span className="tabular-nums">{formatFileSize(file.size)}</span>
          </>
        )}
      </div>

      {!isLoadingFile && pageCount > 0 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleSelectAll}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            All
          </button>
          <button
            type="button"
            onClick={handleClearSelection}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-500 transition hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
          >
            Clear
          </button>
        </div>
      )}
    </>
  );

  const sidebarContent = (
    <>
      {/* Output Format */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Image format
        </span>
        <div
          role="radiogroup"
          aria-label="Image format"
          className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950"
        >
          <button
            type="button"
            role="radio"
            aria-checked={format === "jpeg"}
            onClick={() => setFormat("jpeg")}
            className={cn(
              "rounded-lg px-3 py-2 text-xs font-semibold transition",
              format === "jpeg"
                ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-white dark:ring-slate-700"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            )}
          >
            JPG (Smaller)
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={format === "png"}
            onClick={() => setFormat("png")}
            className={cn(
              "rounded-lg px-3 py-2 text-xs font-semibold transition",
              format === "png"
                ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-white dark:ring-slate-700"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            )}
          >
            PNG (Lossless)
          </button>
        </div>
      </div>

      {/* Resolution / Quality */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Resolution
        </span>
        <div
          role="radiogroup"
          aria-label="Image resolution"
          className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950"
        >
          {QUALITY_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={quality === option.id}
              onClick={() => setQuality(option.id)}
              className={cn(
                "flex flex-col items-center rounded-lg px-2 py-2 text-xs font-semibold transition",
                quality === option.id
                  ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-white dark:ring-slate-700"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              )}
            >
              <span>{option.label}</span>
              <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                {option.hint}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Output Base Name */}
      <div className="space-y-1.5">
        <label
          htmlFor="pdf-images-output-filename"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Output filename
        </label>
        <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950">
          <input
            id="pdf-images-output-filename"
            type="text"
            value={outputBaseName}
            onChange={(event) => setOutputBaseName(event.target.value)}
            placeholder="document"
            className="w-full bg-transparent px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
          />
          <span className="flex items-center border-l border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            {outputExtension}
          </span>
        </div>
      </div>

      {/* Tip */}
      <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600 dark:bg-slate-800/50 dark:text-slate-400">
        <Info
          className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500"
          aria-hidden="true"
        />
        <p>
          Click any page thumbnail to include or skip it. Multiple pages are
          downloaded together in a single ZIP archive.
        </p>
      </div>
    </>
  );

  return (
    <ToolLayout
      title={tool.title}
      description={tool.description}
      icon={
        <Images
          className={cn("h-5 w-5", tool.colors.iconClass)}
          aria-hidden="true"
        />
      }
      iconContainerClass={tool.colors.iconContainerClass}
      accentButtonClass={tool.colors.accentButtonClass}
      status={status}
      progress={progress}
      processingLabel={processingLabel}
      processingSublabel="Rendering pages locally inside your browser — zero uploads."
      errorMessage={errorMessage}
      onDismissError={() => setErrorMessage(null)}
      result={resultInfo}
      onDownload={handleDownload}
      onReset={handleReset}
      primaryActionLabel={
        isLoadingFile
          ? "Reading PDF…"
          : selectedPages.length === 1
            ? `Export 1 ${format === "png" ? "PNG" : "JPG"}`
            : `Export ${selectedPages.length} Images`
      }
      primaryActionDisabled={isLoadingFile || selectedPages.length === 0}
      onPrimaryAction={() => {
        void handleConvert();
      }}
      sidebarTitle="Export Settings"
      sidebar={sidebarContent}
      toolbar={toolbarContent}
      dropzone={
        <FileDropzone
          accept={PDF_ACCEPT}
          multiple={false}
          maxSizeBytes={MAX_FILE_SIZE_BYTES}
          onFilesAccepted={(files) => {
            void handleFilesAccepted(files);
          }}
          title="Drop a PDF file here"
          subtitle="Select a PDF document to render pages as high-resolution JPG or PNG images"
          buttonLabel="Select PDF File"
          acceptedFormatsLabel="PDF file"
          accentButtonClass={tool.colors.accentButtonClass}
        />
      }
    >
      {isLoadingFile ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="aspect-[3/4] animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {pageNumbers.map((pageNum) => {
            const isSelected = selectedSet.has(pageNum);

            return (
              <button
                key={pageNum}
                type="button"
                onClick={() => handleTogglePage(pageNum)}
                aria-pressed={isSelected}
                aria-label={`Page ${pageNum}${isSelected ? ", selected" : ", not selected"}`}
                className={cn(
                  "group flex flex-col rounded-2xl border p-2.5 text-left transition-all duration-150 focus-visible:ring-sky-500",
                  isSelected
                    ? "border-sky-400 bg-sky-50/40 shadow-sm ring-1 ring-sky-400/50 dark:border-sky-600 dark:bg-sky-950/25 dark:ring-sky-600/40"
                    : "border-slate-200 bg-white opacity-55 hover:border-slate-300 hover:opacity-85 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                )}
              >
                <div className="relative">
                  <PdfPageThumbnail pdfDoc={pdfDoc} pageNumber={pageNum} />

                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-sky-500 text-white shadow-sm"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                  )}
                </div>

                <div className="mt-2.5 flex items-center justify-between px-0.5">
                  <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                    Page {pageNum}
                  </span>
                  <span
                    className={cn(
                      "text-[10px] font-semibold uppercase tracking-wide",
                      isSelected
                        ? "text-sky-600 dark:text-sky-400"
                        : "text-slate-400 dark:text-slate-500"
                    )}
                  >
                    {isSelected ? format.toUpperCase() : "Skip"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </ToolLayout>
  );
}

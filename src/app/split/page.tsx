"use client";

import * as React from "react";
import { saveAs } from "file-saver";
import {
  Check,
  FileArchive,
  FileText,
  Info,
  Layers,
  Scissors,
  Sparkles,
} from "lucide-react";
import { FileDropzone } from "@/components/shared/FileDropzone";
import { PdfPageThumbnail } from "@/components/shared/PdfPageThumbnail";
import { ToolLayout } from "@/components/shared/ToolLayout";
import {
  disposePdfJsDocument,
  loadPdfJsDocument,
  type PdfJsDocument,
} from "@/lib/pdf/pdfjs-client";
import {
  formatPagesToRangeExpression,
  inspectPdfForSplit,
  parsePageRanges,
  splitPdfFile,
  type SplitMode,
  type SplitPdfResult,
} from "@/lib/pdf/split";
import { getToolBySlug } from "@/lib/tools-registry";
import { cn, formatFileSize, sanitizeFileName } from "@/lib/utils";
import type { ResultFileInfo, WorkflowStatus } from "@/types/tool";

const PDF_ACCEPT = {
  "application/pdf": [".pdf"],
} as const;

const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB

export default function SplitPdfPage() {
  const tool = getToolBySlug("split-pdf");

  const [file, setFile] = React.useState<File | null>(null);
  const [pageCount, setPageCount] = React.useState<number>(0);
  const [pdfDoc, setPdfDoc] = React.useState<PdfJsDocument | null>(null);
  const [isLoadingFile, setIsLoadingFile] = React.useState<boolean>(false);

  const [mode, setMode] = React.useState<SplitMode>("ranges");
  const [rangeExpression, setRangeExpression] = React.useState<string>("");
  const [mergeRanges, setMergeRanges] = React.useState<boolean>(true);
  const [outputBaseName, setOutputBaseName] = React.useState<string>("");

  const [status, setStatus] = React.useState<WorkflowStatus>("idle");
  const [progress, setProgress] = React.useState<number>(0);
  const [processingLabel, setProcessingLabel] = React.useState<string>(
    "Splitting your PDF…"
  );
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [splitResult, setSplitResult] = React.useState<SplitPdfResult | null>(
    null
  );

  // Incremented on new file / reset so stale async tasks are safely ignored.
  const sessionRef = React.useRef<number>(0);

  // Release PDF.js worker resources whenever pdfDoc changes or unmounts.
  React.useEffect(() => {
    return () => {
      if (pdfDoc) {
        void disposePdfJsDocument(pdfDoc);
      }
    };
  }, [pdfDoc]);

  const parsedRanges = React.useMemo(() => {
    if (pageCount < 1) {
      return { ranges: [], selectedPages: [], error: null };
    }
    return parsePageRanges(rangeExpression, pageCount);
  }, [rangeExpression, pageCount]);

  const selectedPageSet = React.useMemo(
    () => new Set<number>(parsedRanges.selectedPages),
    [parsedRanges.selectedPages]
  );

  // Map each page number to its output Part index when splitting into separate range PDFs.
  const pagePartMap = React.useMemo(() => {
    const map = new Map<number, number>();
    if (mode !== "ranges" || mergeRanges || parsedRanges.ranges.length <= 1) {
      return map;
    }
    parsedRanges.ranges.forEach((range, rangeIdx) => {
      for (let p = range.start; p <= range.end; p++) {
        if (!map.has(p)) {
          map.set(p, rangeIdx + 1);
        }
      }
    });
    return map;
  }, [mode, mergeRanges, parsedRanges.ranges]);

  const handleFilesAccepted = React.useCallback(async (acceptedFiles: File[]) => {
    const selectedFile = acceptedFiles[0];
    if (!selectedFile) return;

    const currentSession = ++sessionRef.current;

    setErrorMessage(null);
    setSplitResult(null);
    setPdfDoc(null);
    setIsLoadingFile(true);
    setFile(selectedFile);
    setPageCount(0);
    setOutputBaseName(sanitizeFileName(selectedFile.name));
    setStatus("editing");

    try {
      const meta = await inspectPdfForSplit(selectedFile);
      if (sessionRef.current !== currentSession) return;

      setPageCount(meta.pageCount);
      setRangeExpression(meta.pageCount > 1 ? `1-${meta.pageCount}` : "1");
      setIsLoadingFile(false);

      // Load visual preview document separately so thumbnail failures never block splitting.
      loadPdfJsDocument(selectedFile)
        .then((loadedDoc) => {
          if (sessionRef.current !== currentSession) {
            void disposePdfJsDocument(loadedDoc);
            return;
          }
          setPdfDoc(loadedDoc);
        })
        .catch(() => {
          // Graceful fallback cards will remain visible inside PdfPageThumbnail.
        });
    } catch (error) {
      if (sessionRef.current !== currentSession) return;

      const message =
        error instanceof Error
          ? error.message
          : `"${selectedFile.name}" could not be read.`;
      setFile(null);
      setPageCount(0);
      setIsLoadingFile(false);
      setStatus("idle");
      setErrorMessage(message);
    }
  }, []);

  const handleTogglePage = React.useCallback(
    (pageNumber: number) => {
      if (mode !== "ranges" || pageCount < 1) return;

      const nextSet = new Set(selectedPageSet);
      if (nextSet.has(pageNumber)) {
        nextSet.delete(pageNumber);
      } else {
        nextSet.add(pageNumber);
      }
      setRangeExpression(formatPagesToRangeExpression(Array.from(nextSet)));
    },
    [mode, pageCount, selectedPageSet]
  );

  const handleSelectAll = React.useCallback(() => {
    if (pageCount < 1) return;
    setRangeExpression(pageCount > 1 ? `1-${pageCount}` : "1");
  }, [pageCount]);

  const handleSelectOdd = React.useCallback(() => {
    const pages: number[] = [];
    for (let p = 1; p <= pageCount; p += 2) pages.push(p);
    setRangeExpression(formatPagesToRangeExpression(pages));
  }, [pageCount]);

  const handleSelectEven = React.useCallback(() => {
    const pages: number[] = [];
    for (let p = 2; p <= pageCount; p += 2) pages.push(p);
    setRangeExpression(formatPagesToRangeExpression(pages));
  }, [pageCount]);

  const handleClearSelection = React.useCallback(() => {
    setRangeExpression("");
  }, []);

  const handleSplit = React.useCallback(async () => {
    if (!file || isLoadingFile) return;

    if (mode === "ranges" && parsedRanges.error) {
      setErrorMessage(parsedRanges.error);
      return;
    }

    const currentSession = sessionRef.current;
    setErrorMessage(null);
    setProgress(0);
    setProcessingLabel("Reading source PDF…");
    setStatus("processing");

    try {
      const result = await splitPdfFile(file, {
        mode,
        rangeExpression,
        mergeRanges,
        outputBaseName,
        onProgress: (update) => {
          if (sessionRef.current !== currentSession) return;
          setProgress(update.percent);
          setProcessingLabel(update.message);
        },
      });

      if (sessionRef.current !== currentSession) return;

      setSplitResult(result);
      setStatus("done");

      // Automatically trigger browser download once ready.
      saveAs(result.blob, result.fileName);
    } catch (error) {
      if (sessionRef.current !== currentSession) return;

      const message =
        error instanceof Error
          ? error.message
          : "Failed to split PDF. Please check your settings and try again.";
      setErrorMessage(message);
      setStatus("editing");
    }
  }, [
    file,
    isLoadingFile,
    mode,
    mergeRanges,
    outputBaseName,
    parsedRanges.error,
    rangeExpression,
  ]);

  const handleDownload = React.useCallback(() => {
    if (!splitResult) return;
    saveAs(splitResult.blob, splitResult.fileName);
  }, [splitResult]);

  const handleReset = React.useCallback(() => {
    sessionRef.current += 1;
    setFile(null);
    setPageCount(0);
    setPdfDoc(null);
    setIsLoadingFile(false);
    setMode("ranges");
    setRangeExpression("");
    setMergeRanges(true);
    setOutputBaseName("");
    setStatus("idle");
    setProgress(0);
    setProcessingLabel("Splitting your PDF…");
    setErrorMessage(null);
    setSplitResult(null);
  }, []);

  const willProduceZip =
    (mode === "every-page" && pageCount > 1) ||
    (mode === "ranges" && !mergeRanges && parsedRanges.ranges.length > 1);

  const canSplit =
    file !== null &&
    !isLoadingFile &&
    pageCount > 0 &&
    (mode === "every-page" || parsedRanges.error === null);

  const primaryActionLabel = isLoadingFile
    ? "Reading PDF…"
    : mode === "every-page"
      ? pageCount > 1
        ? `Split into ${pageCount} PDFs`
        : "Extract Page"
      : parsedRanges.selectedPages.length > 0 && !parsedRanges.error
        ? willProduceZip
          ? `Split into ${parsedRanges.ranges.length} PDFs`
          : `Extract ${parsedRanges.selectedPages.length} ${
              parsedRanges.selectedPages.length === 1 ? "Page" : "Pages"
            }`
        : "Extract Pages";

  const resultInfo: ResultFileInfo | null = splitResult
    ? {
        fileName: splitResult.fileName,
        fileSize: splitResult.fileSize,
        pageCount: splitResult.isZip
          ? undefined
          : splitResult.extractedPageCount,
        itemCount: splitResult.isZip ? splitResult.outputFileCount : undefined,
        summary: splitResult.isZip
          ? `Created ${splitResult.outputFileCount} separate PDF files packaged into a ZIP archive. Your download should start automatically.`
          : `Extracted ${splitResult.extractedPageCount} ${
              splitResult.extractedPageCount === 1 ? "page" : "pages"
            } into a single PDF file. Your download should start automatically.`,
      }
    : null;

  const pageNumbers = React.useMemo(
    () => Array.from({ length: pageCount }, (_, index) => index + 1),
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
            ? "Counting pages…"
            : `${pageCount} ${pageCount === 1 ? "page" : "pages"}`}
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

      {mode === "ranges" && pageCount > 0 && !isLoadingFile ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleSelectAll}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            All
          </button>
          <button
            type="button"
            onClick={handleSelectOdd}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Odd
          </button>
          <button
            type="button"
            onClick={handleSelectEven}
            disabled={pageCount < 2}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Even
          </button>
          <button
            type="button"
            onClick={handleClearSelection}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-500 transition hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
          >
            Clear
          </button>
        </div>
      ) : mode === "every-page" && pageCount > 0 ? (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
          <FileArchive className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {pageCount > 1
              ? `${pageCount} separate PDFs (ZIP)`
              : "1 PDF file"}
          </span>
        </span>
      ) : null}
    </>
  );

  const sidebarContent = (
    <>
      {/* Split Mode Segmented Toggle */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Split mode
        </span>
        <div
          role="radiogroup"
          aria-label="Split mode"
          className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950"
        >
          <button
            type="button"
            role="radio"
            aria-checked={mode === "ranges"}
            onClick={() => setMode("ranges")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition",
              mode === "ranges"
                ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-white dark:ring-slate-700"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            )}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Page Ranges</span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={mode === "every-page"}
            onClick={() => setMode("every-page")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition",
              mode === "every-page"
                ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-white dark:ring-slate-700"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            )}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Every Page</span>
          </button>
        </div>
      </div>

      {/* Mode-specific Controls */}
      {mode === "ranges" ? (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="split-range-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Pages to extract
            </label>
            <input
              id="split-range-input"
              type="text"
              value={rangeExpression}
              onChange={(event) => setRangeExpression(event.target.value)}
              placeholder={pageCount > 1 ? `e.g. 1-3, ${pageCount}` : "1"}
              disabled={isLoadingFile}
              className={cn(
                "w-full rounded-xl border bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500",
                parsedRanges.error && !isLoadingFile
                  ? "border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-700"
                  : "border-slate-200 focus:border-amber-500 focus:ring-amber-500/20 dark:border-slate-700"
              )}
            />

            {!isLoadingFile && parsedRanges.error ? (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">
                {parsedRanges.error}
              </p>
            ) : !isLoadingFile && parsedRanges.selectedPages.length > 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                <strong className="font-semibold text-slate-700 dark:text-slate-200">
                  {parsedRanges.selectedPages.length}
                </strong>{" "}
                of {pageCount} {pageCount === 1 ? "page" : "pages"} selected
                {!mergeRanges && parsedRanges.ranges.length > 1
                  ? ` across ${parsedRanges.ranges.length} separate PDFs`
                  : ""}
              </p>
            ) : null}
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 transition hover:bg-slate-100/70 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800/70">
            <input
              type="checkbox"
              checked={mergeRanges}
              onChange={(event) => setMergeRanges(event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500 dark:border-slate-600 dark:bg-slate-900"
            />
            <span className="space-y-0.5">
              <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                Merge all ranges into one PDF
              </span>
              <span className="block text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {mergeRanges
                  ? "Selected pages are combined into a single PDF file."
                  : "Each comma-separated range downloads as its own PDF inside a ZIP."}
              </span>
            </span>
          </label>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200">
          <div className="flex items-start gap-2.5">
            {pageCount > 1 ? (
              <FileArchive className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            ) : (
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            )}
            <p>
              {pageCount > 1
                ? `Every page (1–${pageCount}) will be converted into an individual 1-page PDF and packaged in a single ZIP download.`
                : "This PDF has 1 page. It will be exported as a single PDF file."}
            </p>
          </div>
        </div>
      )}

      {/* Output Base Name */}
      <div className="space-y-1.5">
        <label
          htmlFor="split-output-filename"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Output filename
        </label>
        <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-500/20 dark:border-slate-700 dark:bg-slate-950">
          <input
            id="split-output-filename"
            type="text"
            value={outputBaseName}
            onChange={(event) => setOutputBaseName(event.target.value)}
            placeholder="document"
            className="w-full bg-transparent px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
          />
          <span className="flex items-center border-l border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            {willProduceZip ? ".zip" : ".pdf"}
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
          {mode === "ranges"
            ? "Click any page thumbnail to toggle selection, or type custom ranges like 1-3, 5, 8-10."
            : "Switch back to Page Ranges if you only want to extract specific pages."}
        </p>
      </div>
    </>
  );

  return (
    <ToolLayout
      title={tool.title}
      description={tool.description}
      icon={
        <Scissors
          className={cn("h-5 w-5", tool.colors.iconClass)}
          aria-hidden="true"
        />
      }
      iconContainerClass={tool.colors.iconContainerClass}
      accentButtonClass={tool.colors.accentButtonClass}
      status={status}
      progress={progress}
      processingLabel={processingLabel}
      processingSublabel="Extracting pages locally inside your browser — zero uploads."
      errorMessage={errorMessage}
      onDismissError={() => setErrorMessage(null)}
      result={resultInfo}
      onDownload={handleDownload}
      onReset={handleReset}
      primaryActionLabel={primaryActionLabel}
      primaryActionDisabled={!canSplit}
      onPrimaryAction={() => {
        void handleSplit();
      }}
      sidebarTitle="Split Settings"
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
          subtitle="Select a PDF document to extract page ranges or split every page"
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
            const isSelected =
              mode === "every-page" || selectedPageSet.has(pageNum);
            const partNumber = pagePartMap.get(pageNum);

            const cardContent = (
              <>
                <div className="relative">
                  <PdfPageThumbnail pdfDoc={pdfDoc} pageNumber={pageNum} />

                  {/* Top-Right Status Badge */}
                  {mode === "ranges" && isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-amber-500 text-white shadow-sm"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                  )}

                  {/* Top-Left Part / Burst Pill */}
                  {mode === "every-page" ? (
                    <span className="absolute left-2 top-2 rounded-md bg-amber-600/95 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs dark:bg-amber-500">
                      PDF #{pageNum}
                    </span>
                  ) : partNumber !== undefined ? (
                    <span className="absolute left-2 top-2 rounded-md bg-amber-600/95 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs dark:bg-amber-500">
                      Part {partNumber}
                    </span>
                  ) : null}
                </div>

                <div className="mt-2.5 flex items-center justify-between px-0.5">
                  <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                    Page {pageNum}
                  </span>
                  {mode === "ranges" && (
                    <span
                      className={cn(
                        "text-[10px] font-semibold uppercase tracking-wide",
                        isSelected
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-slate-400 dark:text-slate-500"
                      )}
                    >
                      {isSelected ? "Keep" : "Skip"}
                    </span>
                  )}
                </div>
              </>
            );

            if (mode === "ranges") {
              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => handleTogglePage(pageNum)}
                  aria-pressed={isSelected}
                  aria-label={`Page ${pageNum}${isSelected ? ", selected" : ", not selected"}`}
                  className={cn(
                    "group flex flex-col rounded-2xl border p-2.5 text-left transition-all duration-150 focus-visible:ring-amber-500",
                    isSelected
                      ? "border-amber-400 bg-amber-50/40 shadow-sm ring-1 ring-amber-400/50 dark:border-amber-600 dark:bg-amber-950/25 dark:ring-amber-600/40"
                      : "border-slate-200 bg-white opacity-55 hover:border-slate-300 hover:opacity-85 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                  )}
                >
                  {cardContent}
                </button>
              );
            }

            return (
              <div
                key={pageNum}
                className="flex flex-col rounded-2xl border border-amber-200/90 bg-white p-2.5 shadow-xs dark:border-amber-900/60 dark:bg-slate-900"
              >
                {cardContent}
              </div>
            );
          })}
        </div>
      )}
    </ToolLayout>
  );
}

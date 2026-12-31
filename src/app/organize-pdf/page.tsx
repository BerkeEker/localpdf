"use client";

import * as React from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { saveAs } from "file-saver";
import {
  ArrowLeftRight,
  GripVertical,
  Info,
  LayoutGrid,
  RotateCcw,
  RotateCw,
  Trash2,
} from "lucide-react";
import { FileDropzone } from "@/components/shared/FileDropzone";
import { PdfPageThumbnail } from "@/components/shared/PdfPageThumbnail";
import { ToolLayout } from "@/components/shared/ToolLayout";
import {
  normalizeRotation,
  organizePdfFile,
  type OrganizePdfResult,
  type PageRotation,
} from "@/lib/pdf/organize";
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

interface EditablePageItem {
  id: string;
  originalPageNumber: number;
  rotationDelta: PageRotation;
}

interface SortablePageCardProps {
  item: EditablePageItem;
  index: number;
  pdfDoc: PdfJsDocument | null;
  canDelete: boolean;
  onRotate: (id: string, delta: number) => void;
  onDelete: (id: string) => void;
}

function SortablePageCard({
  item,
  index,
  pdfDoc,
  canDelete,
  onRotate,
  onDelete,
}: SortablePageCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={cn(
        "group relative flex cursor-grab flex-col rounded-2xl border bg-white p-2.5 shadow-xs transition-[border-color,box-shadow,opacity] select-none touch-none active:cursor-grabbing dark:bg-slate-900",
        isDragging
          ? "z-20 scale-[1.02] border-violet-500 opacity-90 shadow-xl ring-2 ring-violet-500/40 dark:border-violet-400"
          : "border-slate-200 hover:border-violet-300 hover:shadow-md dark:border-slate-800 dark:hover:border-violet-700"
      )}
    >
      {/* Top Row: New Position Badge + Drag Handle + Original Page */}
      <div className="mb-2 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <span
            aria-label={`Position ${index + 1}`}
            className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-violet-600 px-1.5 text-[10px] font-bold tabular-nums text-white dark:bg-violet-500"
          >
            {index + 1}
          </span>
          <GripVertical
            className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500"
            aria-hidden="true"
          />
        </div>

        <span className="truncate text-[10px] font-medium text-slate-500 dark:text-slate-400">
          Orig. {item.originalPageNumber}
          {item.rotationDelta !== 0 ? ` · ${item.rotationDelta}°` : ""}
        </span>
      </div>

      {/* Live Rotated Thumbnail */}
      <PdfPageThumbnail
        pdfDoc={pdfDoc}
        pageNumber={item.originalPageNumber}
        rotation={item.rotationDelta}
      />

      {/* Action Buttons */}
      <div className="mt-2.5 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onRotate(item.id, -90);
            }}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
            aria-label={`Rotate page ${item.originalPageNumber} left 90 degrees`}
            title="Rotate left 90°"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-violet-50 hover:text-violet-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-violet-950/60 dark:hover:text-violet-300"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onRotate(item.id, 90);
            }}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
            aria-label={`Rotate page ${item.originalPageNumber} right 90 degrees`}
            title="Rotate right 90°"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-violet-50 hover:text-violet-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-violet-950/60 dark:hover:text-violet-300"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onDelete(item.id);
          }}
          onPointerDown={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          disabled={!canDelete}
          aria-label={`Delete page ${item.originalPageNumber}`}
          title={canDelete ? "Delete page" : "At least 1 page must remain"}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-red-900 dark:hover:bg-red-950/60 dark:hover:text-red-400"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export default function OrganizePdfPage() {
  const tool = getToolBySlug("organize-pdf");

  const [file, setFile] = React.useState<File | null>(null);
  const [originalPageCount, setOriginalPageCount] = React.useState<number>(0);
  const [pages, setPages] = React.useState<EditablePageItem[]>([]);
  const [pdfDoc, setPdfDoc] = React.useState<PdfJsDocument | null>(null);
  const [isLoadingFile, setIsLoadingFile] = React.useState<boolean>(false);

  const [outputFileName, setOutputFileName] = React.useState<string>("");
  const [status, setStatus] = React.useState<WorkflowStatus>("idle");
  const [progress, setProgress] = React.useState<number>(0);
  const [processingLabel, setProcessingLabel] = React.useState<string>(
    "Organizing your PDF…"
  );
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<OrganizePdfResult | null>(null);

  const sessionRef = React.useRef<number>(0);

  React.useEffect(() => {
    return () => {
      if (pdfDoc) {
        void disposePdfJsDocument(pdfDoc);
      }
    };
  }, [pdfDoc]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 150,
        tolerance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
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
    setOriginalPageCount(0);
    setPages([]);
    setOutputFileName(`${sanitizeFileName(selectedFile.name)}_organized`);
    setStatus("editing");

    try {
      const meta = await inspectPdfForSplit(selectedFile);
      if (sessionRef.current !== currentSession) return;

      setOriginalPageCount(meta.pageCount);
      setPages(
        Array.from({ length: meta.pageCount }, (_, idx) => ({
          id: `page-${idx + 1}`,
          originalPageNumber: idx + 1,
          rotationDelta: 0,
        }))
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
      setOriginalPageCount(0);
      setPages([]);
      setIsLoadingFile(false);
      setStatus("idle");
      setErrorMessage(
        error instanceof Error
          ? error.message
          : `"${selectedFile.name}" could not be read.`
      );
    }
  }, []);

  const handleDragEnd = React.useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setPages((prev) => {
      const oldIndex = prev.findIndex((item) => item.id === active.id);
      const newIndex = prev.findIndex((item) => item.id === over.id);
      if (oldIndex === -1 || newIndex === -1) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  }, []);

  const handleRotatePage = React.useCallback((id: string, delta: number) => {
    setPages((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              rotationDelta: normalizeRotation(item.rotationDelta + delta),
            }
          : item
      )
    );
  }, []);

  const handleDeletePage = React.useCallback((id: string) => {
    setPages((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((item) => item.id !== id);
    });
  }, []);

  const handleRotateAll = React.useCallback((delta: number) => {
    setPages((prev) =>
      prev.map((item) => ({
        ...item,
        rotationDelta: normalizeRotation(item.rotationDelta + delta),
      }))
    );
  }, []);

  const handleResetRotations = React.useCallback(() => {
    setPages((prev) => prev.map((item) => ({ ...item, rotationDelta: 0 })));
  }, []);

  const handleReverseOrder = React.useCallback(() => {
    setPages((prev) => [...prev].reverse());
  }, []);

  const handleRestoreAll = React.useCallback(() => {
    if (originalPageCount < 1) return;
    setPages(
      Array.from({ length: originalPageCount }, (_, idx) => ({
        id: `page-${idx + 1}`,
        originalPageNumber: idx + 1,
        rotationDelta: 0,
      }))
    );
  }, [originalPageCount]);

  const handleSave = React.useCallback(async () => {
    if (!file || isLoadingFile || pages.length === 0) return;

    const currentSession = sessionRef.current;
    setErrorMessage(null);
    setProgress(0);
    setProcessingLabel("Reading source PDF…");
    setStatus("processing");

    try {
      const organized = await organizePdfFile(file, {
        pages: pages.map((item) => ({
          originalPageNumber: item.originalPageNumber,
          rotationDelta: item.rotationDelta,
        })),
        outputFileName,
        onProgress: (update) => {
          if (sessionRef.current !== currentSession) return;
          setProgress(update.percent);
          setProcessingLabel(update.message);
        },
      });

      if (sessionRef.current !== currentSession) return;

      setResult(organized);
      setStatus("done");
      saveAs(organized.blob, organized.fileName);
    } catch (error) {
      if (sessionRef.current !== currentSession) return;

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to save organized PDF. Please try again."
      );
      setStatus("editing");
    }
  }, [file, isLoadingFile, outputFileName, pages]);

  const handleDownload = React.useCallback(() => {
    if (!result) return;
    saveAs(result.blob, result.fileName);
  }, [result]);

  const handleReset = React.useCallback(() => {
    sessionRef.current += 1;
    setFile(null);
    setOriginalPageCount(0);
    setPages([]);
    setPdfDoc(null);
    setIsLoadingFile(false);
    setOutputFileName("");
    setStatus("idle");
    setProgress(0);
    setProcessingLabel("Organizing your PDF…");
    setErrorMessage(null);
    setResult(null);
  }, []);

  const deletedCount = Math.max(0, originalPageCount - pages.length);
  const rotatedCount = pages.filter((item) => item.rotationDelta !== 0).length;

  const resultInfo: ResultFileInfo | null = result
    ? {
        fileName: result.fileName,
        fileSize: result.fileSize,
        pageCount: result.pageCount,
        summary: `Saved ${result.pageCount} ${
          result.pageCount === 1 ? "page" : "pages"
        }${result.deletedCount > 0 ? `, removed ${result.deletedCount}` : ""}${
          result.rotatedCount > 0 ? `, rotated ${result.rotatedCount}` : ""
        }. Your download should start automatically.`,
      }
    : null;

  const toolbarContent = (
    <>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
        {file && (
          <span
            title={file.name}
            className="max-w-[180px] truncate font-bold text-slate-900 dark:text-white"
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
            : `${pages.length} kept`}
        </span>
        {deletedCount > 0 && (
          <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-600 dark:bg-red-950/60 dark:text-red-300">
            {deletedCount} deleted
          </span>
        )}
        {rotatedCount > 0 && (
          <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-600 dark:bg-violet-950/60 dark:text-violet-300">
            {rotatedCount} rotated
          </span>
        )}
        {file && (
          <span className="hidden tabular-nums sm:inline">
            ({formatFileSize(file.size)})
          </span>
        )}
      </div>

      {!isLoadingFile && pages.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleReverseOrder}
            disabled={pages.length < 2}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reverse</span>
          </button>

          <button
            type="button"
            onClick={handleRestoreAll}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            Restore All
          </button>
        </div>
      )}
    </>
  );

  const sidebarContent = (
    <>
      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 text-center dark:border-slate-800 dark:bg-slate-800/50">
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Keeping
          </p>
          <p className="mt-0.5 text-base font-bold tabular-nums text-slate-900 dark:text-white">
            {isLoadingFile ? "…" : pages.length}
          </p>
        </div>
        <div className="border-x border-slate-200/80 dark:border-slate-700/80">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Deleted
          </p>
          <p className="mt-0.5 text-base font-bold tabular-nums text-slate-900 dark:text-white">
            {deletedCount}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Rotated
          </p>
          <p className="mt-0.5 text-base font-bold tabular-nums text-slate-900 dark:text-white">
            {rotatedCount}
          </p>
        </div>
      </div>

      {/* Bulk Rotation */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Rotate all pages
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleRotateAll(-90)}
            disabled={isLoadingFile || pages.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-violet-50 hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-violet-950/50 dark:hover:text-violet-300"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>90° Left</span>
          </button>

          <button
            type="button"
            onClick={() => handleRotateAll(90)}
            disabled={isLoadingFile || pages.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-violet-50 hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-violet-950/50 dark:hover:text-violet-300"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>90° Right</span>
          </button>
        </div>

        {rotatedCount > 0 && (
          <button
            type="button"
            onClick={handleResetRotations}
            className="w-full rounded-lg py-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
          >
            Reset all rotations
          </button>
        )}
      </div>

      {/* Output Filename */}
      <div className="space-y-1.5">
        <label
          htmlFor="organize-output-filename"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Output filename
        </label>
        <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-500/20 dark:border-slate-700 dark:bg-slate-950">
          <input
            id="organize-output-filename"
            type="text"
            value={outputFileName}
            onChange={(event) => setOutputFileName(event.target.value)}
            placeholder="organized"
            className="w-full bg-transparent px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
          />
          <span className="flex items-center border-l border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            .pdf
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
          Drag thumbnails to reorder pages, use the card buttons to rotate or
          remove pages, or click <strong>Restore All</strong> to undo changes.
        </p>
      </div>
    </>
  );

  return (
    <ToolLayout
      title={tool.title}
      description={tool.description}
      icon={
        <LayoutGrid
          className={cn("h-5 w-5", tool.colors.iconClass)}
          aria-hidden="true"
        />
      }
      iconContainerClass={tool.colors.iconContainerClass}
      accentButtonClass={tool.colors.accentButtonClass}
      status={status}
      progress={progress}
      processingLabel={processingLabel}
      processingSublabel="Saving your organized PDF locally inside your browser — zero uploads."
      errorMessage={errorMessage}
      onDismissError={() => setErrorMessage(null)}
      result={resultInfo}
      onDownload={handleDownload}
      onReset={handleReset}
      primaryActionLabel={
        isLoadingFile ? "Reading PDF…" : "Save Organized PDF"
      }
      primaryActionDisabled={isLoadingFile || pages.length === 0}
      onPrimaryAction={() => {
        void handleSave();
      }}
      sidebarTitle="Organize Options"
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
          subtitle="Reorder, rotate, and delete pages using visual thumbnails"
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
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={pages.map((item) => item.id)}
            strategy={rectSortingStrategy}
          >
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
              {pages.map((item, index) => (
                <SortablePageCard
                  key={item.id}
                  item={item}
                  index={index}
                  pdfDoc={pdfDoc}
                  canDelete={pages.length > 1}
                  onRotate={handleRotatePage}
                  onDelete={handleDeletePage}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </ToolLayout>
  );
}

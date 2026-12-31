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
  ArrowDownAZ,
  ArrowLeftRight,
  FileText,
  Files,
  GripVertical,
  Info,
  Loader2,
  X,
} from "lucide-react";
import { FileDropzone } from "@/components/shared/FileDropzone";
import { ToolLayout } from "@/components/shared/ToolLayout";
import { getPdfPageCount, mergePdfFiles, type MergePdfResult } from "@/lib/pdf/merge";
import { getToolBySlug } from "@/lib/tools-registry";
import { cn, formatFileSize } from "@/lib/utils";
import type { ResultFileInfo, WorkflowStatus } from "@/types/tool";

const PDF_ACCEPT = {
  "application/pdf": [".pdf"],
} as const;

const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB per file

interface PdfFileItem {
  id: string;
  file: File;
  name: string;
  size: number;
  pageCount: number | null;
  isLoadingMeta: boolean;
}

function createItemId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface SortablePdfCardProps {
  item: PdfFileItem;
  index: number;
  onRemove: (id: string) => void;
}

function SortablePdfCard({ item, index, onRemove }: SortablePdfCardProps) {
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
        "group relative flex cursor-grab flex-col justify-between rounded-2xl border bg-white p-4 shadow-xs transition-[border-color,box-shadow,opacity] select-none touch-none active:cursor-grabbing dark:bg-slate-900",
        isDragging
          ? "z-20 scale-[1.02] border-rose-500 opacity-90 shadow-xl ring-2 ring-rose-500/40 dark:border-rose-400"
          : "border-slate-200 hover:border-rose-300 hover:shadow-md dark:border-slate-800 dark:hover:border-rose-700"
      )}
    >
      {/* Top Row: Sequence badge, drag handle, and remove button */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            aria-label={`Position ${index + 1}`}
            className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-rose-600 px-1.5 text-[11px] font-bold tabular-nums text-white dark:bg-rose-500"
          >
            #{index + 1}
          </span>
          <GripVertical
            className="h-4 w-4 text-slate-400 transition-colors group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300"
            aria-hidden="true"
          />
        </div>

        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onRemove(item.id);
          }}
          onPointerDown={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          aria-label={`Remove ${item.name}`}
          title="Remove file"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/60 dark:hover:text-red-400"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Middle Visual PDF Representation */}
      <div className="my-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/80 py-6 dark:border-slate-800 dark:bg-slate-800/40">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-200/70 dark:bg-rose-950/60 dark:text-rose-400 dark:ring-rose-800/60">
          <FileText className="h-6 w-6" aria-hidden="true" />
        </div>
        <span className="mt-2 rounded bg-rose-100/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:bg-rose-950/80 dark:text-rose-300">
          PDF
        </span>
      </div>

      {/* File Details */}
      <div className="min-w-0 space-y-1.5">
        <p
          title={item.name}
          className="truncate text-sm font-semibold text-slate-900 dark:text-white"
        >
          {item.name}
        </p>

        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">{formatFileSize(item.size)}</span>

          {item.isLoadingMeta ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              <span>Reading…</span>
            </span>
          ) : item.pageCount !== null ? (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {item.pageCount} {item.pageCount === 1 ? "page" : "pages"}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function MergePdfPage() {
  const tool = getToolBySlug("merge-pdf");

  const [items, setItems] = React.useState<PdfFileItem[]>([]);
  const [status, setStatus] = React.useState<WorkflowStatus>("idle");
  const [progress, setProgress] = React.useState<number>(0);
  const [processingLabel, setProcessingLabel] = React.useState<string>(
    "Merging your PDF files…"
  );
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [outputFileName, setOutputFileName] = React.useState<string>("merged");
  const [mergeResult, setMergeResult] = React.useState<MergePdfResult | null>(
    null
  );

  // Incremented on reset so in-flight metadata reads from a previous session are ignored.
  const sessionRef = React.useRef<number>(0);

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

  const handleFilesAccepted = React.useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length === 0) return;

    const currentSession = sessionRef.current;
    setErrorMessage(null);
    setMergeResult(null);

    const newItems: PdfFileItem[] = acceptedFiles.map((file) => ({
      id: createItemId(),
      file,
      name: file.name,
      size: file.size,
      pageCount: null,
      isLoadingMeta: true,
    }));

    setItems((prev) => [...prev, ...newItems]);
    setStatus("editing");

    // Inspect each PDF asynchronously in parallel for page count and readability.
    void Promise.all(
      newItems.map(async (item) => {
        try {
          const pageCount = await getPdfPageCount(item.file);
          return { id: item.id, name: item.name, pageCount, error: null as string | null };
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : `"${item.name}" could not be read.`;
          return { id: item.id, name: item.name, pageCount: null, error: message };
        }
      })
    ).then((results) => {
      if (sessionRef.current !== currentSession) return;

      const failedIds = new Set<string>();
      const failedMessages: string[] = [];
      const countMap = new Map<string, number>();

      for (const res of results) {
        if (res.error !== null || res.pageCount === null) {
          failedIds.add(res.id);
          if (res.error) failedMessages.push(res.error);
        } else {
          countMap.set(res.id, res.pageCount);
        }
      }

      if (failedMessages.length > 0) {
        setErrorMessage(failedMessages.join(" "));
      }

      setItems((prev) => {
        const next = prev
          .filter((item) => !failedIds.has(item.id))
          .map((item) => {
            const resolvedCount = countMap.get(item.id);
            if (resolvedCount !== undefined) {
              return { ...item, pageCount: resolvedCount, isLoadingMeta: false };
            }
            return item;
          });

        return next;
      });
    });
  }, []);

  // Return to idle automatically if all files are removed or excluded after validation.
  React.useEffect(() => {
    if (status === "editing" && items.length === 0) {
      setStatus("idle");
    }
  }, [items.length, status]);

  const handleDragEnd = React.useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setItems((prev) => {
      const oldIndex = prev.findIndex((item) => item.id === active.id);
      const newIndex = prev.findIndex((item) => item.id === over.id);
      if (oldIndex === -1 || newIndex === -1) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  }, []);

  const handleRemoveItem = React.useCallback((id: string) => {
    setItems((prev) => {
      const next = prev.filter((item) => item.id !== id);
      return next;
    });
    setErrorMessage(null);
  }, []);

  const handleSortAlphabetically = React.useCallback(() => {
    setItems((prev) =>
      [...prev].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" })
      )
    );
  }, []);

  const handleReverseOrder = React.useCallback(() => {
    setItems((prev) => [...prev].reverse());
  }, []);

  const handleMerge = React.useCallback(async () => {
    if (items.length < 2) {
      setErrorMessage("Please add at least 2 PDF files to merge.");
      return;
    }

    const currentSession = sessionRef.current;
    setErrorMessage(null);
    setProgress(0);
    setProcessingLabel("Preparing merged document…");
    setStatus("processing");

    try {
      const result = await mergePdfFiles(
        items.map((item) => item.file),
        {
          outputFileName,
          onProgress: (update) => {
            if (sessionRef.current !== currentSession) return;
            setProgress(update.percent);
            setProcessingLabel(update.message);
          },
        }
      );

      if (sessionRef.current !== currentSession) return;

      setMergeResult(result);
      setStatus("done");

      // Automatically trigger browser download once ready.
      saveAs(result.blob, result.fileName);
    } catch (error) {
      if (sessionRef.current !== currentSession) return;

      const message =
        error instanceof Error
          ? error.message
          : "Failed to merge PDF files. Please try again.";
      setErrorMessage(message);
      setStatus("editing");
    }
  }, [items, outputFileName]);

  const handleDownload = React.useCallback(() => {
    if (!mergeResult) return;
    saveAs(mergeResult.blob, mergeResult.fileName);
  }, [mergeResult]);

  const handleReset = React.useCallback(() => {
    sessionRef.current += 1;
    setItems([]);
    setStatus("idle");
    setProgress(0);
    setProcessingLabel("Merging your PDF files…");
    setErrorMessage(null);
    setOutputFileName("merged");
    setMergeResult(null);
  }, []);

  const hasLoadingItems = items.some((item) => item.isLoadingMeta);
  const totalSize = items.reduce((sum, item) => sum + item.size, 0);
  const totalPages = items.reduce((sum, item) => sum + (item.pageCount ?? 0), 0);
  const canMerge = items.length >= 2 && !hasLoadingItems;

  const resultInfo: ResultFileInfo | null = mergeResult
    ? {
        fileName: mergeResult.fileName,
        fileSize: mergeResult.fileSize,
        pageCount: mergeResult.totalPages,
        summary: `Combined ${mergeResult.mergedFileCount} PDF files (${mergeResult.totalPages} ${
          mergeResult.totalPages === 1 ? "page" : "pages"
        }). Your download should start automatically.`,
      }
    : null;

  const toolbarContent = (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
        <span className="font-bold text-slate-900 dark:text-white">
          {items.length} {items.length === 1 ? "file" : "files"}
        </span>
        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
          &bull;
        </span>
        <span className="tabular-nums">
          {hasLoadingItems
            ? "Counting pages…"
            : `${totalPages} ${totalPages === 1 ? "page" : "pages"}`}
        </span>
        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
          &bull;
        </span>
        <span className="tabular-nums">{formatFileSize(totalSize)}</span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleSortAlphabetically}
          disabled={items.length < 2}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <ArrowDownAZ className="h-3.5 w-3.5" aria-hidden="true" />
          <span>A–Z</span>
        </button>

        <button
          type="button"
          onClick={handleReverseOrder}
          disabled={items.length < 2}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reverse</span>
        </button>
      </div>
    </>
  );

  const sidebarContent = (
    <>
      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 text-center dark:border-slate-800 dark:bg-slate-800/50">
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Files
          </p>
          <p className="mt-0.5 text-base font-bold tabular-nums text-slate-900 dark:text-white">
            {items.length}
          </p>
        </div>
        <div className="border-x border-slate-200/80 dark:border-slate-700/80">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Pages
          </p>
          <p className="mt-0.5 text-base font-bold tabular-nums text-slate-900 dark:text-white">
            {hasLoadingItems ? "…" : totalPages}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Size
          </p>
          <p className="mt-0.5 text-xs font-bold leading-6 tabular-nums text-slate-900 dark:text-white">
            {formatFileSize(totalSize)}
          </p>
        </div>
      </div>

      {/* Output Filename */}
      <div className="space-y-1.5">
        <label
          htmlFor="merge-output-filename"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Output filename
        </label>
        <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-rose-500 focus-within:ring-2 focus-within:ring-rose-500/20 dark:border-slate-700 dark:bg-slate-950">
          <input
            id="merge-output-filename"
            type="text"
            value={outputFileName}
            onChange={(event) => setOutputFileName(event.target.value)}
            placeholder="merged"
            className="w-full bg-transparent px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
          />
          <span className="flex items-center border-l border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            .pdf
          </span>
        </div>
      </div>

      {/* Validation Notice when < 2 files */}
      {items.length < 2 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 text-xs font-medium leading-relaxed text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
          Add at least 1 more PDF file to merge.
        </div>
      )}

      {/* Reorder Tip */}
      <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600 dark:bg-slate-800/50 dark:text-slate-400">
        <Info
          className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500"
          aria-hidden="true"
        />
        <p>
          Drag and drop file cards to change the final page order. Files are
          merged sequentially from <strong>#1</strong> to{" "}
          <strong>#{items.length}</strong>.
        </p>
      </div>
    </>
  );

  return (
    <ToolLayout
      title={tool.title}
      description={tool.description}
      icon={<Files className={cn("h-5 w-5", tool.colors.iconClass)} aria-hidden="true" />}
      iconContainerClass={tool.colors.iconContainerClass}
      accentButtonClass={tool.colors.accentButtonClass}
      status={status}
      progress={progress}
      processingLabel={processingLabel}
      processingSublabel="Combining pages directly in your browser — zero uploads."
      errorMessage={errorMessage}
      onDismissError={() => setErrorMessage(null)}
      result={resultInfo}
      onDownload={handleDownload}
      onReset={handleReset}
      primaryActionLabel={
        hasLoadingItems
          ? "Reading PDFs…"
          : items.length >= 2
            ? `Merge ${items.length} PDFs`
            : "Merge PDF"
      }
      primaryActionDisabled={!canMerge}
      onPrimaryAction={() => {
        void handleMerge();
      }}
      sidebarTitle="Merge Settings"
      sidebar={sidebarContent}
      toolbar={toolbarContent}
      dropzone={
        <FileDropzone
          accept={PDF_ACCEPT}
          multiple
          maxSizeBytes={MAX_FILE_SIZE_BYTES}
          onFilesAccepted={handleFilesAccepted}
          title="Drop PDF files here"
          subtitle="Select two or more PDF documents to combine into a single file"
          buttonLabel="Select PDF Files"
          acceptedFormatsLabel="PDF files"
          accentButtonClass={tool.colors.accentButtonClass}
        />
      }
    >
      <div className="space-y-6">
        {/* Sortable Grid */}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={items.map((item) => item.id)}
            strategy={rectSortingStrategy}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((item, index) => (
                <SortablePdfCard
                  key={item.id}
                  item={item}
                  index={index}
                  onRemove={handleRemoveItem}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>

        {/* Compact Add More Dropzone */}
        <FileDropzone
          compact
          accept={PDF_ACCEPT}
          multiple
          maxSizeBytes={MAX_FILE_SIZE_BYTES}
          onFilesAccepted={handleFilesAccepted}
          title="Add more PDF files"
          buttonLabel="Add PDFs"
          acceptedFormatsLabel="PDF"
          accentButtonClass={tool.colors.accentButtonClass}
        />
      </div>
    </ToolLayout>
  );
}

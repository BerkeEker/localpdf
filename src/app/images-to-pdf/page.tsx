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
  GripVertical,
  ImagePlus,
  Info,
  X,
} from "lucide-react";
import { FileDropzone } from "@/components/shared/FileDropzone";
import { ToolLayout } from "@/components/shared/ToolLayout";
import { revokeObjectUrls } from "@/hooks/useObjectUrl";
import {
  convertImagesToPdf,
  type ImagesToPdfResult,
  type PageMarginOption,
  type PageOrientation,
  type PageSizeOption,
} from "@/lib/pdf/images-to-pdf";
import { getToolBySlug } from "@/lib/tools-registry";
import { cn, formatFileSize } from "@/lib/utils";
import type { ResultFileInfo, WorkflowStatus } from "@/types/tool";

const IMAGE_ACCEPT = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
} as const;

const MAX_IMAGE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB per image

interface ImageItem {
  id: string;
  file: File;
  name: string;
  size: number;
  previewUrl: string;
}

function createItemId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `img-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface SortableImageCardProps {
  item: ImageItem;
  index: number;
  onRemove: (id: string) => void;
}

function SortableImageCard({ item, index, onRemove }: SortableImageCardProps) {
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
        "group relative flex cursor-grab flex-col justify-between rounded-2xl border bg-white p-3 shadow-xs transition-[border-color,box-shadow,opacity] select-none touch-none active:cursor-grabbing dark:bg-slate-900",
        isDragging
          ? "z-20 scale-[1.02] border-emerald-500 opacity-90 shadow-xl ring-2 ring-emerald-500/40 dark:border-emerald-400"
          : "border-slate-200 hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:hover:border-emerald-700"
      )}
    >
      {/* Header Row */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            aria-label={`Page ${index + 1}`}
            className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[11px] font-bold tabular-nums text-white dark:bg-emerald-500"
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
          title="Remove image"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/60 dark:hover:text-red-400"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Image Preview */}
      <div className="relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200/70 dark:bg-slate-800 dark:ring-slate-700/70">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.previewUrl}
          alt={item.name}
          draggable={false}
          className="h-full w-full object-contain p-1"
        />
      </div>

      {/* File Info */}
      <div className="mt-2.5 min-w-0 space-y-0.5 px-0.5">
        <p
          title={item.name}
          className="truncate text-xs font-semibold text-slate-900 dark:text-white"
        >
          {item.name}
        </p>
        <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
          {formatFileSize(item.size)}
        </p>
      </div>
    </div>
  );
}

const PAGE_SIZE_OPTIONS: readonly { id: PageSizeOption; label: string }[] = [
  { id: "a4", label: "A4" },
  { id: "letter", label: "Letter" },
  { id: "fit", label: "Fit" },
] as const;

const ORIENTATION_OPTIONS: readonly { id: PageOrientation; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "portrait", label: "Portrait" },
  { id: "landscape", label: "Landscape" },
] as const;

const MARGIN_OPTIONS: readonly { id: PageMarginOption; label: string }[] = [
  { id: "none", label: "None" },
  { id: "small", label: "Small" },
  { id: "medium", label: "Medium" },
  { id: "large", label: "Large" },
] as const;

export default function ImagesToPdfPage() {
  const tool = getToolBySlug("images-to-pdf");

  const [items, setItems] = React.useState<ImageItem[]>([]);
  const [pageSize, setPageSize] = React.useState<PageSizeOption>("a4");
  const [orientation, setOrientation] = React.useState<PageOrientation>("auto");
  const [margin, setMargin] = React.useState<PageMarginOption>("small");
  const [outputFileName, setOutputFileName] = React.useState<string>("images");

  const [status, setStatus] = React.useState<WorkflowStatus>("idle");
  const [progress, setProgress] = React.useState<number>(0);
  const [processingLabel, setProcessingLabel] = React.useState<string>(
    "Converting images to PDF…"
  );
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<ImagesToPdfResult | null>(null);

  // Track every created object URL so every preview is safely revoked on removal or unmount.
  const urlsRef = React.useRef<Set<string>>(new Set());
  const sessionRef = React.useRef<number>(0);

  React.useEffect(() => {
    const activeUrls = urlsRef.current;
    return () => {
      revokeObjectUrls(activeUrls);
      activeUrls.clear();
    };
  }, []);

  // Return to idle automatically when all images are removed.
  React.useEffect(() => {
    if (status === "editing" && items.length === 0) {
      setStatus("idle");
    }
  }, [items.length, status]);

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

    setErrorMessage(null);
    setResult(null);

    const added: ImageItem[] = acceptedFiles.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      urlsRef.current.add(previewUrl);
      return {
        id: createItemId(),
        file,
        name: file.name,
        size: file.size,
        previewUrl,
      };
    });

    setItems((prev) => [...prev, ...added]);
    setStatus("editing");
  }, []);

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
      const target = prev.find((item) => item.id === id);
      if (target) {
        revokeObjectUrls([target.previewUrl]);
        urlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
    setErrorMessage(null);
  }, []);

  const handleSortAlphabetically = React.useCallback(() => {
    setItems((prev) =>
      [...prev].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, {
          numeric: true,
          sensitivity: "base",
        })
      )
    );
  }, []);

  const handleReverseOrder = React.useCallback(() => {
    setItems((prev) => [...prev].reverse());
  }, []);

  const handleConvert = React.useCallback(async () => {
    if (items.length === 0) return;

    const currentSession = sessionRef.current;
    setErrorMessage(null);
    setProgress(0);
    setProcessingLabel("Preparing PDF document…");
    setStatus("processing");

    try {
      const pdfResult = await convertImagesToPdf(
        items.map((item) => item.file),
        {
          pageSize,
          orientation,
          margin,
          outputFileName,
          onProgress: (update) => {
            if (sessionRef.current !== currentSession) return;
            setProgress(update.percent);
            setProcessingLabel(update.message);
          },
        }
      );

      if (sessionRef.current !== currentSession) return;

      setResult(pdfResult);
      setStatus("done");
      saveAs(pdfResult.blob, pdfResult.fileName);
    } catch (error) {
      if (sessionRef.current !== currentSession) return;

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to convert images to PDF. Please try again."
      );
      setStatus("editing");
    }
  }, [items, margin, orientation, outputFileName, pageSize]);

  const handleDownload = React.useCallback(() => {
    if (!result) return;
    saveAs(result.blob, result.fileName);
  }, [result]);

  const handleReset = React.useCallback(() => {
    sessionRef.current += 1;
    revokeObjectUrls(urlsRef.current);
    urlsRef.current.clear();

    setItems([]);
    setPageSize("a4");
    setOrientation("auto");
    setMargin("small");
    setOutputFileName("images");
    setStatus("idle");
    setProgress(0);
    setProcessingLabel("Converting images to PDF…");
    setErrorMessage(null);
    setResult(null);
  }, []);

  const totalSize = items.reduce((sum, item) => sum + item.size, 0);

  const resultInfo: ResultFileInfo | null = result
    ? {
        fileName: result.fileName,
        fileSize: result.fileSize,
        pageCount: result.pageCount,
        summary: `Combined ${result.pageCount} ${
          result.pageCount === 1 ? "image" : "images"
        } into a single PDF. Your download should start automatically.`,
      }
    : null;

  const toolbarContent = (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
        <span className="font-bold text-slate-900 dark:text-white">
          {items.length} {items.length === 1 ? "image" : "images"}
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
      {/* Page Size */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Page size
        </span>
        <div
          role="radiogroup"
          aria-label="Page size"
          className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950"
        >
          {PAGE_SIZE_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={pageSize === option.id}
              onClick={() => setPageSize(option.id)}
              className={cn(
                "rounded-lg px-2 py-2 text-xs font-semibold transition",
                pageSize === option.id
                  ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-white dark:ring-slate-700"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* Orientation */}
      {pageSize !== "fit" && (
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Orientation
          </span>
          <div
            role="radiogroup"
            aria-label="Page orientation"
            className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950"
          >
            {ORIENTATION_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={orientation === option.id}
                onClick={() => setOrientation(option.id)}
                className={cn(
                  "rounded-lg px-2 py-2 text-xs font-semibold transition",
                  orientation === option.id
                    ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-white dark:ring-slate-700"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Margin */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Margin
        </span>
        <div
          role="radiogroup"
          aria-label="Page margin"
          className="grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950"
        >
          {MARGIN_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={margin === option.id}
              onClick={() => setMargin(option.id)}
              className={cn(
                "rounded-lg px-1.5 py-2 text-xs font-semibold transition",
                margin === option.id
                  ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-white dark:ring-slate-700"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* Output Filename */}
      <div className="space-y-1.5">
        <label
          htmlFor="images-output-filename"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Output filename
        </label>
        <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950">
          <input
            id="images-output-filename"
            type="text"
            value={outputFileName}
            onChange={(event) => setOutputFileName(event.target.value)}
            placeholder="images"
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
          Drag and drop image cards to reorder PDF pages. Choose{" "}
          <strong>Fit</strong> to match each page to its image dimensions.
        </p>
      </div>
    </>
  );

  return (
    <ToolLayout
      title={tool.title}
      description={tool.description}
      icon={
        <ImagePlus
          className={cn("h-5 w-5", tool.colors.iconClass)}
          aria-hidden="true"
        />
      }
      iconContainerClass={tool.colors.iconContainerClass}
      accentButtonClass={tool.colors.accentButtonClass}
      status={status}
      progress={progress}
      processingLabel={processingLabel}
      processingSublabel="Embedding images locally inside your browser — zero uploads."
      errorMessage={errorMessage}
      onDismissError={() => setErrorMessage(null)}
      result={resultInfo}
      onDownload={handleDownload}
      onReset={handleReset}
      primaryActionLabel={
        items.length === 1
          ? "Convert 1 Image to PDF"
          : `Convert ${items.length} Images to PDF`
      }
      primaryActionDisabled={items.length === 0}
      onPrimaryAction={() => {
        void handleConvert();
      }}
      sidebarTitle="PDF Layout"
      sidebar={sidebarContent}
      toolbar={toolbarContent}
      dropzone={
        <FileDropzone
          accept={IMAGE_ACCEPT}
          multiple
          maxSizeBytes={MAX_IMAGE_SIZE_BYTES}
          onFilesAccepted={handleFilesAccepted}
          title="Drop JPG or PNG images here"
          subtitle="Select one or more images to convert into a clean PDF document"
          buttonLabel="Select Images"
          acceptedFormatsLabel="JPG · PNG"
          accentButtonClass={tool.colors.accentButtonClass}
        />
      }
    >
      <div className="space-y-6">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={items.map((item) => item.id)}
            strategy={rectSortingStrategy}
          >
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
              {items.map((item, index) => (
                <SortableImageCard
                  key={item.id}
                  item={item}
                  index={index}
                  onRemove={handleRemoveItem}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>

        <FileDropzone
          compact
          accept={IMAGE_ACCEPT}
          multiple
          maxSizeBytes={MAX_IMAGE_SIZE_BYTES}
          onFilesAccepted={handleFilesAccepted}
          title="Add more images"
          buttonLabel="Add Images"
          acceptedFormatsLabel="JPG · PNG"
          accentButtonClass={tool.colors.accentButtonClass}
        />
      </div>
    </ToolLayout>
  );
}

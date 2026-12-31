"use client";

import * as React from "react";
import { FileText } from "lucide-react";
import { releaseCanvas } from "@/hooks/useObjectUrl";
import type { PdfJsDocument } from "@/lib/pdf/pdfjs-client";
import { cn } from "@/lib/utils";

export interface PdfPageThumbnailProps {
  /** Loaded pdfjs-dist document proxy. When null, a clean placeholder card renders. */
  pdfDoc: PdfJsDocument | null;
  /** 1-based page number to render. */
  pageNumber: number;
  /** Target CSS pixel width of the rendered thumbnail canvas. */
  width?: number;
  /** Additional rotation offset in degrees (0, 90, 180, 270). */
  rotation?: number;
  /** Optional extra className for the outer container. */
  className?: string;
}

export function PdfPageThumbnail({
  pdfDoc,
  pageNumber,
  width = 220,
  rotation = 0,
  className,
}: PdfPageThumbnailProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  const [isVisible, setIsVisible] = React.useState(false);
  const [status, setStatus] = React.useState<
    "idle" | "rendering" | "ready" | "error"
  >("idle");

  // Lazy-load thumbnails only when they scroll near the viewport.
  React.useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    if (typeof IntersectionObserver === "undefined") {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  React.useEffect(() => {
    if (!isVisible || !pdfDoc) {
      setStatus("idle");
      return;
    }

    let cancelled = false;
    let activeRenderTask: { cancel: () => void; promise: Promise<void> } | null =
      null;

    const canvas = canvasRef.current;

    const renderPage = async () => {
      let page: Awaited<ReturnType<PdfJsDocument["getPage"]>> | null = null;

      try {
        setStatus("rendering");
        page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const targetCanvas = canvasRef.current;
        if (!targetCanvas) return;

        const context = targetCanvas.getContext("2d");
        if (!context) {
          setStatus("error");
          return;
        }

        const totalRotation = ((page.rotate || 0) + rotation) % 360;
        const baseViewport = page.getViewport({
          scale: 1,
          rotation: totalRotation,
        });

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssScale = width / Math.max(baseViewport.width, 1);
        const renderViewport = page.getViewport({
          scale: cssScale * dpr,
          rotation: totalRotation,
        });

        targetCanvas.width = Math.max(1, Math.floor(renderViewport.width));
        targetCanvas.height = Math.max(1, Math.floor(renderViewport.height));

        // Clear background to crisp white before drawing PDF contents.
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, targetCanvas.width, targetCanvas.height);

        const renderTask = page.render({
          canvasContext: context,
          canvas: targetCanvas,
          viewport: renderViewport,
        });

        activeRenderTask = renderTask;
        await renderTask.promise;

        if (!cancelled) {
          setStatus("ready");
        }
      } catch (error) {
        if (cancelled) return;
        const isCancelled =
          error instanceof Error &&
          error.name.toLowerCase().includes("cancel");
        if (!isCancelled) {
          setStatus("error");
        }
      } finally {
        // Release cached operator lists, fonts, and decoded images after rasterizing.
        if (page && typeof page.cleanup === "function") {
          try {
            page.cleanup();
          } catch {
            // Ignore cleanup errors during teardown.
          }
        }
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      if (activeRenderTask) {
        try {
          activeRenderTask.cancel();
        } catch {
          // Ignore cancellation errors on unmounted canvases.
        }
      }
      releaseCanvas(canvas);
    };
  }, [isVisible, pdfDoc, pageNumber, width, rotation]);

  const showFallback = !pdfDoc || status === "error";
  const showSkeleton = pdfDoc !== null && status !== "ready" && status !== "error";

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-lg bg-white ring-1 ring-slate-200/80 dark:bg-slate-800 dark:ring-slate-700/80",
        className
      )}
    >
      <canvas
        ref={canvasRef}
        aria-label={`Preview of page ${pageNumber}`}
        className={cn(
          "h-full w-full object-contain transition-opacity duration-200",
          status === "ready" ? "opacity-100" : "opacity-0"
        )}
      />

      {showSkeleton && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-slate-100 dark:bg-slate-800"
        />
      )}

      {showFallback && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-50 text-slate-400 dark:bg-slate-800/80 dark:text-slate-500">
          <FileText className="h-8 w-8" aria-hidden="true" />
          <span className="text-[11px] font-semibold">Page {pageNumber}</span>
        </div>
      )}
    </div>
  );
}

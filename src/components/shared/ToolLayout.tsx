"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Loader2,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import { cn, formatFileSize } from "@/lib/utils";
import type { ResultFileInfo, WorkflowStatus } from "@/types/tool";

export interface ToolLayoutProps {
  /** Display name of the current PDF tool. */
  title: string;
  /** Short description shown in the workspace header. */
  description: string;
  /** Rendered Lucide icon element for the tool header. */
  icon: React.ReactNode;
  /** Tailwind classes styling the tool icon badge container. */
  iconContainerClass?: string;
  /** Current client-side workflow state. */
  status: WorkflowStatus;
  /** Optional determinate progress value between 0 and 100. */
  progress?: number;
  /** Primary label shown inside the processing overlay. */
  processingLabel?: string;
  /** Optional secondary hint shown inside the processing overlay. */
  processingSublabel?: string;
  /** Optional error message shown as a dismissible inline banner. */
  errorMessage?: string | null;
  /** Callback to dismiss the error banner. */
  onDismissError?: () => void;
  /** Metadata about the completed output file or ZIP archive. */
  result?: ResultFileInfo | null;
  /** Callback triggered when clicking the Download button on the result screen. */
  onDownload?: () => void;
  /** Callback triggered when clicking "Start New" or clearing the workspace. */
  onReset: () => void;
  /** Label for the primary action button inside the right sidebar. */
  primaryActionLabel: string;
  /** Disable the primary action button (e.g. insufficient files or invalid settings). */
  primaryActionDisabled?: boolean;
  /** Callback fired when clicking the primary action button. */
  onPrimaryAction: () => void;
  /** Dropzone element rendered while status === "idle". */
  dropzone: React.ReactNode;
  /** Main left/center workspace canvas (thumbnails, sortable grid, previews). */
  children: React.ReactNode;
  /** Tool-specific settings rendered in the right sidebar. */
  sidebar: React.ReactNode;
  /** Optional compact toolbar rendered above the main preview canvas. */
  toolbar?: React.ReactNode;
  /** Heading for the right settings sidebar. */
  sidebarTitle?: string;
  /** Optional Tailwind classes overriding the primary CTA button color. */
  accentButtonClass?: string;
  /** Optional custom href for the back link. Defaults to "/". */
  backHref?: string;
  /** Optional custom label for the back link. Defaults to "All Tools". */
  backLabel?: string;
}

export function ToolLayout({
  title,
  description,
  icon,
  iconContainerClass,
  status,
  progress,
  processingLabel = "Processing in your browser…",
  processingSublabel = "Your files never leave this device.",
  errorMessage,
  onDismissError,
  result,
  onDownload,
  onReset,
  primaryActionLabel,
  primaryActionDisabled = false,
  onPrimaryAction,
  dropzone,
  children,
  sidebar,
  toolbar,
  sidebarTitle = "Settings",
  accentButtonClass,
  backHref = "/",
  backLabel = "All Tools",
}: ToolLayoutProps) {
  const isProcessing = status === "processing";
  const hasDeterminateProgress =
    typeof progress === "number" && Number.isFinite(progress);
  const clampedProgress = hasDeterminateProgress
    ? Math.max(0, Math.min(100, Math.round(progress)))
    : 0;

  const defaultButtonStyle =
    "bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-500 text-white dark:bg-rose-500 dark:hover:bg-rose-600";

  return (
    <div className="flex flex-1 flex-col">
      {/* Tool Header Bar */}
      <div className="border-b border-slate-200/80 bg-white dark:border-slate-800/80 dark:bg-slate-900/60">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3.5">
            <Link
              href={backHref}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{backLabel}</span>
            </Link>

            <div className="flex min-w-0 items-center gap-3">
              <div
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                  iconContainerClass ??
                    "bg-slate-100 text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
                )}
              >
                {icon}
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-bold tracking-tight text-slate-900 sm:text-xl dark:text-white">
                  {title}
                </h1>
                <p className="truncate text-xs text-slate-500 sm:text-sm dark:text-slate-400">
                  {description}
                </p>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 self-start sm:self-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800/70">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Processed Locally</span>
            </span>
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="relative mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Global Inline Error Banner */}
        {errorMessage && (
          <div
            role="alert"
            className="mb-6 flex items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
                aria-hidden="true"
              />
              <p className="font-medium leading-relaxed">{errorMessage}</p>
            </div>
            {onDismissError && (
              <button
                type="button"
                onClick={onDismissError}
                aria-label="Dismiss error"
                className="rounded-lg p-1 text-red-600 transition hover:bg-red-100 hover:text-red-800 dark:text-red-300 dark:hover:bg-red-900/60 dark:hover:text-red-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {/* IDLE STATE: Centered spacious upload dropzone */}
        {status === "idle" && (
          <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center py-4 sm:py-8">
            {dropzone}
          </div>
        )}

        {/* ERROR STATE (fallback when no workspace items are active) */}
        {status === "error" && (
          <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-10 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600 ring-1 ring-red-200 dark:bg-red-950/60 dark:text-red-400 dark:ring-red-800/70">
              <AlertCircle className="h-7 w-7" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Something went wrong
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {errorMessage ||
                "We couldn't finish processing your files in the browser."}
            </p>
            <button
              type="button"
              onClick={onReset}
              className="mt-6 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-5 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Start New</span>
            </button>
          </div>
        )}

        {/* EDITING / PROCESSING STATE: Split preview canvas + right settings sidebar */}
        {(status === "editing" || isProcessing) && (
          <div className="relative flex flex-1 flex-col gap-6 lg:flex-row lg:items-start">
            {/* Left / Center Preview & Reordering Area */}
            <section
              aria-label="Workspace preview"
              className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900/70"
            >
              {toolbar && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-slate-50/70 px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-900">
                  {toolbar}
                </div>
              )}

              <div className="min-h-[360px] flex-1 p-4 sm:p-6">{children}</div>
            </section>

            {/* Right Settings Sidebar */}
            <aside
              aria-label={sidebarTitle}
              className="flex w-full shrink-0 flex-col rounded-2xl border border-slate-200 bg-white shadow-xs lg:sticky lg:top-24 lg:w-[340px] xl:w-[380px] dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  {sidebarTitle}
                </h2>
              </div>

              <div className="flex-1 space-y-5 p-5">{sidebar}</div>

              <div className="space-y-2.5 border-t border-slate-200/80 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/90">
                <button
                  type="button"
                  onClick={onPrimaryAction}
                  disabled={primaryActionDisabled || isProcessing}
                  className={cn(
                    "inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-semibold shadow-sm transition-all duration-150 hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
                    accentButtonClass ?? defaultButtonStyle
                  )}
                >
                  <span>{primaryActionLabel}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onReset}
                  disabled={isProcessing}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Start New</span>
                </button>
              </div>
            </aside>

            {/* Full-Workspace Processing Overlay */}
            {isProcessing && (
              <div
                role="status"
                aria-live="polite"
                aria-busy="true"
                className="absolute inset-0 z-30 flex items-center justify-center rounded-2xl bg-white/80 p-6 backdrop-blur-sm dark:bg-slate-950/80"
              >
                <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl dark:border-slate-800 dark:bg-slate-900">
                  <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                    <Loader2
                      className="h-7 w-7 animate-spin"
                      aria-hidden="true"
                    />
                  </div>

                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {processingLabel}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                    {processingSublabel}
                  </p>

                  {/* Progress Bar */}
                  <div className="mt-6">
                    <div
                      className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                      role="progressbar"
                      aria-valuenow={
                        hasDeterminateProgress ? clampedProgress : undefined
                      }
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      {hasDeterminateProgress ? (
                        <div
                          className="h-full rounded-full bg-rose-600 transition-[width] duration-200 ease-out dark:bg-rose-500"
                          style={{ width: `${clampedProgress}%` }}
                        />
                      ) : (
                        <div className="animate-indeterminate h-full w-1/2 rounded-full bg-rose-600 dark:bg-rose-500" />
                      )}
                    </div>

                    {hasDeterminateProgress && (
                      <p className="mt-2 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                        {clampedProgress}% complete
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* DONE STATE: Direct download & Start New panel */}
        {status === "done" && (
          <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center py-6 sm:py-12">
            <div className="w-full rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-10 dark:border-slate-800 dark:bg-slate-900">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-800/70">
                <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
              </div>

              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Your file is ready!
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                {result?.summary ??
                  "Processing completed locally inside your browser with zero uploads."}
              </p>

              {/* Output File Summary Card */}
              {result && (
                <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 text-left dark:border-slate-800 dark:bg-slate-800/50">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {result.fileName}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    {typeof result.fileSize === "number" && (
                      <span>{formatFileSize(result.fileSize)}</span>
                    )}
                    {typeof result.pageCount === "number" && (
                      <span>
                        {result.pageCount}{" "}
                        {result.pageCount === 1 ? "page" : "pages"}
                      </span>
                    )}
                    {typeof result.itemCount === "number" && (
                      <span>
                        {result.itemCount}{" "}
                        {result.itemCount === 1 ? "file" : "files"}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                {onDownload && (
                  <button
                    type="button"
                    onClick={onDownload}
                    className={cn(
                      "inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold shadow-sm transition-all duration-150 hover:shadow-md active:scale-[0.98]",
                      accentButtonClass ?? defaultButtonStyle
                    )}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Download File</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onReset}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Start New</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import * as React from "react";
import {
  useDropzone,
  type Accept,
  type FileError,
  type FileRejection,
} from "react-dropzone";
import {
  AlertCircle,
  FilePlus2,
  FileX2,
  Lock,
  Plus,
  UploadCloud,
  X,
} from "lucide-react";
import { cn, formatFileSize } from "@/lib/utils";

export interface FileDropzoneProps {
  /** MIME/extension map accepted by react-dropzone (e.g. { "application/pdf": [".pdf"] }). */
  accept: Accept;
  /** Allow selecting or dropping multiple files at once. */
  multiple?: boolean;
  /** Optional per-file size limit in bytes. */
  maxSizeBytes?: number;
  /** Optional max number of files in a single selection. */
  maxFiles?: number;
  /** Disable file selection and drop interactions. */
  disabled?: boolean;
  /** Callback fired with valid files. */
  onFilesAccepted: (files: File[]) => void;
  /** Optional callback fired when one or more files are rejected. */
  onFilesRejected?: (rejections: FileRejection[]) => void;
  /** Main heading shown in default (non-compact) mode. */
  title?: string;
  /** Supporting helper text below the heading. */
  subtitle?: string;
  /** Label for the primary upload button. */
  buttonLabel?: string;
  /** Human-readable list of allowed formats (e.g. "PDF files"). */
  acceptedFormatsLabel?: string;
  /** Optional Tailwind classes overriding the primary button accent color. */
  accentButtonClass?: string;
  /** Render a slim inline trigger bar suitable for "Add more files" inside a workspace. */
  compact?: boolean;
  /** Optional extra className for the outer container. */
  className?: string;
}

interface FormattedRejection {
  id: string;
  fileName: string;
  messages: string[];
}

function describeFileError(
  error: FileError,
  maxSizeBytes?: number,
  maxFiles?: number
): string {
  switch (error.code) {
    case "file-invalid-type":
      return "Unsupported file format.";
    case "file-too-large":
      return maxSizeBytes
        ? `Exceeds maximum size of ${formatFileSize(maxSizeBytes)}.`
        : "File is too large.";
    case "too-many-files":
      return maxFiles
        ? `You can select up to ${maxFiles} ${maxFiles === 1 ? "file" : "files"} at a time.`
        : "Too many files selected.";
    default:
      return error.message || "File could not be added.";
  }
}

export function FileDropzone({
  accept,
  multiple = false,
  maxSizeBytes,
  maxFiles,
  disabled = false,
  onFilesAccepted,
  onFilesRejected,
  title,
  subtitle,
  buttonLabel,
  acceptedFormatsLabel,
  accentButtonClass,
  compact = false,
  className,
}: FileDropzoneProps) {
  const [rejections, setRejections] = React.useState<FormattedRejection[]>([]);

  const handleDropAccepted = React.useCallback(
    (acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) {
        setRejections([]);
        onFilesAccepted(acceptedFiles);
      }
    },
    [onFilesAccepted]
  );

  const handleDropRejected = React.useCallback(
    (fileRejections: FileRejection[]) => {
      const formatted: FormattedRejection[] = fileRejections.map(
        (rejection, index) => ({
          id: `${rejection.file.name}-${rejection.file.size}-${index}`,
          fileName: rejection.file.name,
          messages: rejection.errors.map((err) =>
            describeFileError(err, maxSizeBytes, maxFiles)
          ),
        })
      );
      setRejections(formatted);
      onFilesRejected?.(fileRejections);
    },
    [maxFiles, maxSizeBytes, onFilesRejected]
  );

  const {
    getRootProps,
    getInputProps,
    isDragActive,
    isDragAccept,
    isDragReject,
    open,
  } = useDropzone({
    accept,
    multiple,
    maxSize: maxSizeBytes,
    maxFiles,
    disabled,
    onDropAccepted: handleDropAccepted,
    onDropRejected: handleDropRejected,
  });

  const resolvedTitle =
    title ?? (multiple ? "Drop your files here" : "Drop your file here");
  const resolvedSubtitle =
    subtitle ??
    (multiple
      ? "or browse from your device to get started"
      : "or choose a file from your device");
  const resolvedButtonLabel =
    buttonLabel ?? (multiple ? "Select Files" : "Select File");

  const defaultButtonStyle =
    "bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-500 text-white dark:bg-rose-500 dark:hover:bg-rose-600";

  const handleButtonClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (!disabled) {
      open();
    }
  };

  if (compact) {
    return (
      <div className={cn("w-full space-y-2", className)}>
        <div
          {...getRootProps()}
          aria-label={resolvedButtonLabel}
          className={cn(
            "group flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed px-4 py-3 transition-all duration-150",
            disabled && "cursor-not-allowed opacity-60",
            isDragReject
              ? "border-red-400 bg-red-50/80 dark:border-red-700 dark:bg-red-950/30"
              : isDragAccept
                ? "border-emerald-500 bg-emerald-50/80 dark:border-emerald-500 dark:bg-emerald-950/30"
                : isDragActive
                  ? "border-rose-400 bg-rose-50/60 dark:border-rose-600 dark:bg-rose-950/20"
                  : "border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/80 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600 dark:hover:bg-slate-800/70"
          )}
        >
          <input {...getInputProps()} />

          <div className="flex min-w-0 items-center gap-3">
            <span
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors",
                isDragReject
                  ? "bg-red-100 text-red-600 dark:bg-red-950/70 dark:text-red-400"
                  : isDragAccept
                    ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400"
                    : "bg-slate-100 text-slate-600 group-hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:group-hover:bg-slate-700"
              )}
            >
              {isDragReject ? (
                <FileX2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
            </span>

            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isDragReject
                  ? "Unsupported file type"
                  : isDragAccept
                    ? "Release to add files"
                    : resolvedTitle}
              </p>
              {acceptedFormatsLabel && (
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  Accepts {acceptedFormatsLabel}
                  {maxSizeBytes ? ` · Max ${formatFileSize(maxSizeBytes)}` : ""}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleButtonClick}
            disabled={disabled}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold shadow-xs transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60",
              accentButtonClass ?? defaultButtonStyle
            )}
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{resolvedButtonLabel}</span>
          </button>
        </div>

        <RejectionAlertList
          rejections={rejections}
          onDismiss={() => setRejections([])}
        />
      </div>
    );
  }

  return (
    <div className={cn("w-full space-y-4", className)}>
      <div
        {...getRootProps()}
        className={cn(
          "group relative flex min-h-[320px] w-full cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-12 text-center transition-all duration-200 sm:min-h-[380px] sm:px-10 sm:py-16",
          disabled && "cursor-not-allowed opacity-60",
          isDragReject
            ? "scale-[1.005] border-red-400 bg-red-50/90 shadow-lg shadow-red-500/10 dark:border-red-600 dark:bg-red-950/35"
            : isDragAccept
              ? "scale-[1.005] border-emerald-500 bg-emerald-50/90 shadow-lg shadow-emerald-500/10 dark:border-emerald-500 dark:bg-emerald-950/35"
              : isDragActive
                ? "scale-[1.005] border-rose-400 bg-rose-50/70 shadow-lg shadow-rose-500/10 dark:border-rose-500 dark:bg-rose-950/25"
                : "border-slate-300 bg-white shadow-xs hover:border-slate-400 hover:bg-slate-50/80 dark:border-slate-700 dark:bg-slate-900/75 dark:hover:border-slate-600 dark:hover:bg-slate-900"
        )}
      >
        <input {...getInputProps()} />

        {/* Icon Badge */}
        <div
          className={cn(
            "mb-6 flex h-20 w-20 items-center justify-center rounded-2xl transition-transform duration-200",
            isDragActive && "scale-110",
            isDragReject
              ? "bg-red-100 text-red-600 ring-1 ring-red-200 dark:bg-red-950/70 dark:text-red-400 dark:ring-red-800/70"
              : isDragAccept
                ? "bg-emerald-100 text-emerald-600 ring-1 ring-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-400 dark:ring-emerald-800/70"
                : "bg-slate-100 text-slate-700 ring-1 ring-slate-200/80 group-hover:scale-105 group-hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700 dark:group-hover:bg-slate-800/90"
          )}
        >
          {isDragReject ? (
            <FileX2 className="h-9 w-9" aria-hidden="true" />
          ) : (
            <UploadCloud className="h-9 w-9" aria-hidden="true" />
          )}
        </div>

        {/* Heading & Subtitle */}
        <h2
          className={cn(
            "text-xl font-bold tracking-tight sm:text-2xl",
            isDragReject
              ? "text-red-700 dark:text-red-300"
              : isDragAccept
                ? "text-emerald-700 dark:text-emerald-300"
                : "text-slate-900 dark:text-white"
          )}
        >
          {isDragReject
            ? "Unsupported file type"
            : isDragAccept
              ? multiple
                ? "Release to add your files"
                : "Release to load your file"
              : resolvedTitle}
        </h2>

        <p className="mt-2 max-w-md text-sm text-slate-600 sm:text-base dark:text-slate-400">
          {isDragReject
            ? acceptedFormatsLabel
              ? `Please drop ${acceptedFormatsLabel} only.`
              : "Please check the allowed file format and try again."
            : resolvedSubtitle}
        </p>

        {/* Primary Action Button */}
        <button
          type="button"
          onClick={handleButtonClick}
          disabled={disabled}
          className={cn(
            "mt-7 inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-sm font-semibold shadow-sm transition-all duration-150 hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:text-base",
            accentButtonClass ?? defaultButtonStyle
          )}
        >
          <FilePlus2 className="h-5 w-5" aria-hidden="true" />
          <span>{resolvedButtonLabel}</span>
        </button>

        {/* Constraints & Privacy Hint */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
          {acceptedFormatsLabel && (
            <span className="rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {acceptedFormatsLabel}
            </span>
          )}
          {maxSizeBytes && (
            <span>Max {formatFileSize(maxSizeBytes)} per file</span>
          )}
          {multiple && maxFiles && <span>Up to {maxFiles} files</span>}
          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Processed locally — never uploaded</span>
          </span>
        </div>
      </div>

      <RejectionAlertList
        rejections={rejections}
        onDismiss={() => setRejections([])}
      />
    </div>
  );
}

interface RejectionAlertListProps {
  rejections: FormattedRejection[];
  onDismiss: () => void;
}

function RejectionAlertList({
  rejections,
  onDismiss,
}: RejectionAlertListProps) {
  if (rejections.length === 0) return null;

  return (
    <div
      role="alert"
      className="rounded-2xl border border-red-200 bg-red-50/90 p-4 text-sm text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-semibold">
              {rejections.length === 1
                ? "1 file could not be added"
                : `${rejections.length} files could not be added`}
            </p>
            <ul className="space-y-0.5 text-xs text-red-700 dark:text-red-300">
              {rejections.map((item) => (
                <li key={item.id}>
                  <span className="font-medium">{item.fileName}</span> —{" "}
                  {item.messages.join(" ")}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss file errors"
          className="rounded-lg p-1 text-red-600 transition hover:bg-red-100 hover:text-red-800 dark:text-red-300 dark:hover:bg-red-900/60 dark:hover:text-red-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

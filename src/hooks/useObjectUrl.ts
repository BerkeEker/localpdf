"use client";

import * as React from "react";

/**
 * Create a browser object URL for a Blob/File and automatically revoke it
 * whenever the source changes or the component unmounts.
 */
export function useObjectUrl(
  source: Blob | File | null | undefined
): string | null {
  const [objectUrl, setObjectUrl] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!source || typeof URL === "undefined") {
      setObjectUrl(null);
      return;
    }

    const url = URL.createObjectURL(source);
    setObjectUrl(url);

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [source]);

  return objectUrl;
}

/**
 * Safely revoke a collection of generated blob object URLs.
 * Useful when clearing lists of image previews or ZIP download references.
 */
export function revokeObjectUrls(
  urls: Iterable<string | null | undefined>
): void {
  if (typeof URL === "undefined") return;

  for (const url of urls) {
    if (url && url.startsWith("blob:")) {
      URL.revokeObjectURL(url);
    }
  }
}

/**
 * Release a canvas element's 2D drawing buffer and GPU backing store immediately.
 * Prevents cumulative memory pressure on Safari/iOS and Chromium after rendering PDF pages.
 */
export function releaseCanvas(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;

  const context = canvas.getContext("2d");
  if (context) {
    context.clearRect(0, 0, canvas.width, canvas.height);
  }
  canvas.width = 0;
  canvas.height = 0;
}

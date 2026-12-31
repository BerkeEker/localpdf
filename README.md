# LocalPDF — Fast, Free & Private Browser PDF Tools

A modern Next.js (App Router) web application that processes PDF files **100% client-side** inside your browser. User files are never uploaded to a server.

## Tools Included

1. **Merge PDF** (`/merge`) — Upload multiple PDFs, reorder via drag-and-drop, and combine into a single file.
2. **Split PDF** (`/split`) — Extract custom page ranges or split every page into separate PDFs packaged as a ZIP.
3. **Images to PDF** (`/images-to-pdf`) — Convert JPG/PNG images into a PDF with page size, orientation, and margin controls.
4. **PDF to Images** (`/pdf-to-images`) — Render selected PDF pages as crisp JPG or PNG images and download as a single image or ZIP.
5. **Organize PDF** (`/organize-pdf`) — Preview page thumbnails, rotate 90° left/right, delete pages, and reorder via drag-and-drop.

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript
- **Styling & Theme:** Tailwind CSS v4, `next-themes` (Dark/Light mode), `lucide-react`
- **Client-Side PDF Processing:** `pdf-lib`, `pdfjs-dist`, `jszip`, `file-saver`
- **Drag & Drop:** `react-dropzone`, `@dnd-kit/core`, `@dnd-kit/sortable`

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

`npm install` and `npm run build` automatically copy `pdf.worker.min.mjs` from `pdfjs-dist` into `public/` via the `copy-worker` script.

## Deployment (Vercel)

1. Push this repository to GitHub.
2. Import the repository in [Vercel](https://vercel.com).
3. Keep the default **Next.js** preset (`npm install` / `npm run build`). No environment variables are required.

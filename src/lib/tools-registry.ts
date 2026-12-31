import type {
  ToolCategoryOption,
  ToolDefinition,
  ToolSlug,
} from "@/types/tool";

export const TOOL_CATEGORIES: readonly ToolCategoryOption[] = [
  { id: "all", label: "All" },
  { id: "organize", label: "Organize" },
  { id: "convert", label: "Convert" },
] as const;

export const MVP_TOOLS: readonly ToolDefinition[] = [
  {
    slug: "merge-pdf",
    href: "/merge",
    title: "Merge PDF",
    shortTitle: "Merge",
    description:
      "Combine multiple PDF files into one document. Drag and drop to set the exact page order.",
    category: "organize",
    iconName: "files",
    acceptedLabel: "PDF",
    colors: {
      iconContainerClass:
        "bg-rose-50 dark:bg-rose-950/50 ring-1 ring-rose-200/70 dark:ring-rose-800/60",
      iconClass: "text-rose-600 dark:text-rose-400",
      hoverBorderClass: "hover:border-rose-300 dark:hover:border-rose-700",
      hoverGlowClass:
        "from-rose-500/5 via-transparent to-transparent dark:from-rose-400/10",
      badgeClass:
        "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
      accentButtonClass:
        "bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-500 text-white dark:bg-rose-500 dark:hover:bg-rose-600",
    },
  },
  {
    slug: "split-pdf",
    href: "/split",
    title: "Split PDF",
    shortTitle: "Split",
    description:
      "Extract specific page ranges or burst every page into individual PDF files in seconds.",
    category: "organize",
    iconName: "scissors",
    acceptedLabel: "PDF",
    colors: {
      iconContainerClass:
        "bg-amber-50 dark:bg-amber-950/50 ring-1 ring-amber-200/70 dark:ring-amber-800/60",
      iconClass: "text-amber-600 dark:text-amber-400",
      hoverBorderClass: "hover:border-amber-300 dark:hover:border-amber-700",
      hoverGlowClass:
        "from-amber-500/5 via-transparent to-transparent dark:from-amber-400/10",
      badgeClass:
        "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
      accentButtonClass:
        "bg-amber-600 hover:bg-amber-700 focus-visible:ring-amber-500 text-white dark:bg-amber-500 dark:hover:bg-amber-600",
    },
  },
  {
    slug: "images-to-pdf",
    href: "/images-to-pdf",
    title: "Images to PDF",
    shortTitle: "JPG/PNG → PDF",
    description:
      "Convert JPG and PNG images into a clean PDF with custom margins and portrait or landscape layout.",
    category: "convert",
    iconName: "image-plus",
    acceptedLabel: "JPG · PNG",
    colors: {
      iconContainerClass:
        "bg-emerald-50 dark:bg-emerald-950/50 ring-1 ring-emerald-200/70 dark:ring-emerald-800/60",
      iconClass: "text-emerald-600 dark:text-emerald-400",
      hoverBorderClass:
        "hover:border-emerald-300 dark:hover:border-emerald-700",
      hoverGlowClass:
        "from-emerald-500/5 via-transparent to-transparent dark:from-emerald-400/10",
      badgeClass:
        "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
      accentButtonClass:
        "bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-500 text-white dark:bg-emerald-500 dark:hover:bg-emerald-600",
    },
  },
  {
    slug: "pdf-to-images",
    href: "/pdf-to-images",
    title: "PDF to Images",
    shortTitle: "PDF → JPG/PNG",
    description:
      "Render each page of your PDF as crisp JPG or PNG images and download everything as a ZIP.",
    category: "convert",
    iconName: "images",
    acceptedLabel: "PDF → ZIP",
    colors: {
      iconContainerClass:
        "bg-sky-50 dark:bg-sky-950/50 ring-1 ring-sky-200/70 dark:ring-sky-800/60",
      iconClass: "text-sky-600 dark:text-sky-400",
      hoverBorderClass: "hover:border-sky-300 dark:hover:border-sky-700",
      hoverGlowClass:
        "from-sky-500/5 via-transparent to-transparent dark:from-sky-400/10",
      badgeClass:
        "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
      accentButtonClass:
        "bg-sky-600 hover:bg-sky-700 focus-visible:ring-sky-500 text-white dark:bg-sky-500 dark:hover:bg-sky-600",
    },
  },
  {
    slug: "organize-pdf",
    href: "/organize-pdf",
    title: "Organize PDF",
    shortTitle: "Organize",
    description:
      "Inspect page thumbnails, rotate pages 90° left or right, remove unwanted pages, and reorder freely.",
    category: "organize",
    iconName: "layout-grid",
    acceptedLabel: "PDF",
    colors: {
      iconContainerClass:
        "bg-violet-50 dark:bg-violet-950/50 ring-1 ring-violet-200/70 dark:ring-violet-800/60",
      iconClass: "text-violet-600 dark:text-violet-400",
      hoverBorderClass: "hover:border-violet-300 dark:hover:border-violet-700",
      hoverGlowClass:
        "from-violet-500/5 via-transparent to-transparent dark:from-violet-400/10",
      badgeClass:
        "bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
      accentButtonClass:
        "bg-violet-600 hover:bg-violet-700 focus-visible:ring-violet-500 text-white dark:bg-violet-500 dark:hover:bg-violet-600",
    },
  },
] as const;

export function getToolBySlug(slug: ToolSlug): ToolDefinition {
  const found = MVP_TOOLS.find((tool) => tool.slug === slug);
  if (!found) {
    throw new Error(`Unknown tool slug: ${slug}`);
  }
  return found;
}

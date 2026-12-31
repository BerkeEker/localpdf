export type ToolCategory = "all" | "organize" | "convert";

export type ToolItemCategory = Exclude<ToolCategory, "all">;

export type ToolSlug =
  | "merge-pdf"
  | "split-pdf"
  | "images-to-pdf"
  | "pdf-to-images"
  | "organize-pdf";

export type ToolIconName =
  | "files"
  | "scissors"
  | "image-plus"
  | "images"
  | "layout-grid";

export type WorkflowStatus = "idle" | "editing" | "processing" | "done" | "error";

export interface ResultFileInfo {
  fileName: string;
  fileSize?: number;
  pageCount?: number;
  itemCount?: number;
  summary?: string;
}

export interface ToolColorTokens {
  /** Solid subtle container behind the icon */
  iconContainerClass: string;
  /** Icon stroke color */
  iconClass: string;
  /** Card hover border highlight */
  hoverBorderClass: string;
  /** Subtle glow/tint on card hover */
  hoverGlowClass: string;
  /** Category / format badge classes */
  badgeClass: string;
  /** Primary action button fill & hover classes */
  accentButtonClass: string;
}

export interface ToolDefinition {
  slug: ToolSlug;
  href: string;
  title: string;
  shortTitle: string;
  description: string;
  category: ToolItemCategory;
  iconName: ToolIconName;
  acceptedLabel: string;
  colors: ToolColorTokens;
}

export interface ToolCategoryOption {
  id: ToolCategory;
  label: string;
}

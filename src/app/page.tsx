"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Files,
  ImagePlus,
  Images,
  LayoutGrid,
  Lock,
  Scissors,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { MVP_TOOLS, TOOL_CATEGORIES } from "@/lib/tools-registry";
import { cn } from "@/lib/utils";
import type { ToolCategory, ToolIconName } from "@/types/tool";

function ToolIcon({
  name,
  className,
}: {
  name: ToolIconName;
  className?: string;
}) {
  switch (name) {
    case "files":
      return <Files className={className} aria-hidden="true" />;
    case "scissors":
      return <Scissors className={className} aria-hidden="true" />;
    case "image-plus":
      return <ImagePlus className={className} aria-hidden="true" />;
    case "images":
      return <Images className={className} aria-hidden="true" />;
    case "layout-grid":
      return <LayoutGrid className={className} aria-hidden="true" />;
  }
}

const TRUST_FEATURES = [
  {
    icon: Lock,
    title: "Files never leave your device",
    description:
      "Every operation runs directly in browser memory — zero uploads, zero server storage.",
  },
  {
    icon: Zap,
    title: "Instant local processing",
    description:
      "Skip upload and download queues. Merge, split, and reorder PDFs at native speed.",
  },
  {
    icon: Sparkles,
    title: "Free & no watermarks",
    description:
      "Clean output files with no account wall, daily caps, or branding stamps.",
  },
] as const;

export default function HomePage() {
  const [activeCategory, setActiveCategory] =
    React.useState<ToolCategory>("all");

  const filteredTools = React.useMemo(() => {
    if (activeCategory === "all") return MVP_TOOLS;
    return MVP_TOOLS.filter((tool) => tool.category === activeCategory);
  }, [activeCategory]);

  const countForCategory = React.useCallback((category: ToolCategory) => {
    if (category === "all") return MVP_TOOLS.length;
    return MVP_TOOLS.filter((tool) => tool.category === category).length;
  }, []);

  return (
    <div className="flex flex-1 flex-col">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200/70 bg-white dark:border-slate-800/70 dark:bg-slate-900/40">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-72 bg-gradient-to-b from-rose-50/70 via-slate-50/20 to-transparent dark:from-rose-950/20 dark:via-transparent"
        />

        <div className="relative z-10 mx-auto max-w-5xl px-4 pb-12 pt-14 text-center sm:px-6 sm:pb-16 sm:pt-20 lg:px-8">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-emerald-50 px-4 py-1.5 text-xs font-semibold text-emerald-700 shadow-xs dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>100% Client-Side &bull; Zero Uploads</span>
          </div>

          <h1 className="text-balance text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl dark:text-white">
            Every PDF tool you need,{" "}
            <span className="text-rose-600 dark:text-rose-400">
              right in your browser
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-400">
            Merge, split, convert, and organize PDFs with complete privacy.
            Everything runs locally on your device — fast, free, and secure.
          </p>

          {/* Category Filter Tabs */}
          <div
            role="tablist"
            aria-label="Filter PDF tools by category"
            className="mx-auto mt-10 inline-flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-slate-200/90 bg-slate-100/90 p-1.5 shadow-inner dark:border-slate-800 dark:bg-slate-900"
          >
            {TOOL_CATEGORIES.map((category) => {
              const isSelected = activeCategory === category.id;
              const count = countForCategory(category.id);

              return (
                <button
                  key={category.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveCategory(category.id)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-all duration-150",
                    isSelected
                      ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-white dark:ring-slate-700"
                      : "text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200"
                  )}
                >
                  <span>{category.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
                      isSelected
                        ? "bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-300"
                        : "bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Tool Cards Grid */}
      <section
        aria-label="PDF tools"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-12 sm:px-6 sm:py-16 lg:px-8"
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {filteredTools.map((tool) => (
            <Link
              key={tool.slug}
              href={tool.href}
              className={cn(
                "group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900",
                tool.colors.hoverBorderClass
              )}
            >
              {/* Subtle Corner Gradient on Hover */}
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute inset-0 bg-gradient-to-br opacity-0 transition-opacity duration-200 group-hover:opacity-100",
                  tool.colors.hoverGlowClass
                )}
              />

              <div className="relative z-10 flex items-start justify-between gap-4">
                <div
                  className={cn(
                    "flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-105",
                    tool.colors.iconContainerClass
                  )}
                >
                  <ToolIcon
                    name={tool.iconName}
                    className={cn("h-7 w-7", tool.colors.iconClass)}
                  />
                </div>

                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide",
                    tool.colors.badgeClass
                  )}
                >
                  {tool.acceptedLabel}
                </span>
              </div>

              <div className="relative z-10 mt-5 flex-1">
                <h2 className="text-lg font-bold tracking-tight text-slate-900 transition-colors group-hover:text-slate-950 dark:text-white">
                  {tool.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {tool.description}
                </p>
              </div>

              <div className="relative z-10 mt-6 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800/80">
                <span className="text-xs font-medium capitalize text-slate-500 dark:text-slate-400">
                  {tool.category}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 transition-colors group-hover:text-slate-950 dark:text-slate-300 dark:group-hover:text-white">
                  <span>Open tool</span>
                  <ArrowUpRight
                    className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </div>
            </Link>
          ))}
        </div>

        {/* Trust & Privacy Strip */}
        <div className="mt-16 grid grid-cols-1 gap-6 rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8 md:grid-cols-3 dark:border-slate-800 dark:bg-slate-900/70">
          {TRUST_FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div key={feature.title} className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {feature.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {feature.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white py-6 dark:border-slate-800/80 dark:bg-slate-950">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-center text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8 dark:text-slate-400">
          <p>
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              LocalPDF
            </span>{" "}
            — All Phase 1 tools run 100% client-side in your browser.
          </p>
          <p>No tracking. No file uploads. Free forever.</p>
        </div>
      </footer>
    </div>
  );
}

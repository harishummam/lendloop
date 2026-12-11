"use client";

import { useQuery } from "convex/react";
import { Package } from "lucide-react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import { CATEGORIES, type Category } from "@/lib/labels";
import { CategoryGlyph, CategoryIcon } from "./icons";
import { Empty, Skeleton } from "./ui";

export function PublicTools() {
  const tools = useQuery(api.tools.listPublic);
  const [category, setCategory] = useState<Category | null>(null);
  if (!tools) return <Skeleton rows={3} />;
  if (tools.length === 0) {
    return (
      <Empty icon={<Package className="size-5" />} title="Nothing on the board yet">
        Sign in and hang up the first tool.
      </Empty>
    );
  }
  const present = (Object.keys(CATEGORIES) as Category[]).filter((c) => tools.some((t) => t.category === c));
  const shown = tools.filter((t) => !category || t.category === category);
  return (
    <>
      <div role="group" aria-label="Filter by category" className="mt-5 flex flex-wrap gap-2">
        <button className="chip" aria-pressed={category === null} onClick={() => setCategory(null)}>
          All <span className="opacity-70">{tools.length}</span>
        </button>
        {present.map((key) => (
          <button key={key} className="chip" aria-pressed={category === key} onClick={() => setCategory(key)}>
            <CategoryGlyph category={key} className="size-4" />
            {CATEGORIES[key]}
          </button>
        ))}
      </div>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {/* The API returns no ids here on purpose, so the position is the key. */}
        {shown.map((tool, i) => (
          <li key={i} className="card flex items-center gap-3 p-4">
            <CategoryIcon category={tool.category} />
            <span>
              <span className="block font-display text-lg font-semibold wrap-anywhere">{tool.name}</span>
              <span className="text-sm text-muted">{CATEGORIES[tool.category]}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

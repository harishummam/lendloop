"use client";

import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { CATEGORIES } from "@/lib/labels";
import { Empty, Loading } from "./ui";

export function PublicTools() {
  const tools = useQuery(api.tools.listPublic);
  if (!tools) return <Loading />;
  if (tools.length === 0) {
    return <Empty>Nothing is listed yet. Sign in and hang up the first tool.</Empty>;
  }
  return (
    <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {/* The API returns no ids here, so the position is the key. */}
      {tools.map((tool, i) => (
        <li key={i} className="card">
          <p className="font-display text-lg font-semibold wrap-anywhere">{tool.name}</p>
          <p className="mt-1 text-sm text-muted">{CATEGORIES[tool.category]}</p>
        </li>
      ))}
    </ul>
  );
}

"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Inbox, Package, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@convex/_generated/api";
import { CATEGORIES, CONDITIONS, plural, type Category, type Condition } from "@/lib/labels";
import { CategoryGlyph, CategoryIcon } from "./icons";
import { PageHeader } from "./shell";
import { Badge, ConfirmButton, Dialog, Empty, Skeleton, useAction } from "./ui";

type Tool = FunctionReturnType<typeof api.tools.mine>[number];

export function MyListings() {
  const tools = useQuery(api.tools.mine);
  // "List a tool" buttons elsewhere link here with ?new=1. This view only
  // renders in the browser (after sign-in), so reading the URL here is safe.
  const [editing, setEditing] = useState<Tool | "new" | null>(() =>
    new URLSearchParams(window.location.search).has("new") ? "new" : null,
  );
  // Drop ?new=1 so a refresh doesn't reopen the form.
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const addButton = (
    <button className="btn btn-primary" onClick={() => setEditing("new")}>
      <Plus aria-hidden className="size-4" />
      List a tool
    </button>
  );

  return (
    <>
      <PageHeader title="My listings" intro="Tools you're lending. Neighbors see the name, category, condition and description, plus your first name." action={tools && tools.length > 0 && addButton} />

      {!tools ? (
        <Skeleton />
      ) : tools.length === 0 ? (
        <Empty icon={<Package className="size-5" />} title="You haven't listed anything yet">
          A drill, a tent, a pasta machine: if it sits in a cupboard most of the year, a neighbor would love to borrow it.
          <span className="mt-5 block">{addButton}</span>
        </Empty>
      ) : (
        <ul className="mt-6 grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {tools.map((tool) => (
            <Listing key={tool._id} tool={tool} onEdit={() => setEditing(tool)} />
          ))}
        </ul>
      )}

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "List a tool" : "Edit listing"}
      >
        {editing !== null && (
          <ToolForm
            key={editing === "new" ? "new" : editing._id}
            tool={editing === "new" ? undefined : editing}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>
    </>
  );
}

function Listing({ tool, onEdit }: { tool: Tool; onEdit: () => void }) {
  const remove = useMutation(api.tools.remove);
  return (
    <li className="card flex flex-col">
      <div className="flex items-start gap-3">
        <CategoryIcon category={tool.category} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="font-display text-lg leading-snug font-semibold wrap-anywhere">{tool.name}</h2>
            {tool.onLoan ? <Badge>On loan</Badge> : <Badge tone="good">Available</Badge>}
          </div>
          <p className="text-sm text-muted">
            {CATEGORIES[tool.category]} · {CONDITIONS[tool.condition]}
          </p>
        </div>
      </div>
      <p className="mt-3 line-clamp-3 wrap-anywhere">{tool.description}</p>

      {tool.waitingRequests > 0 && (
        <Link
          href="/dashboard/incoming"
          className="mt-4 flex items-center gap-2 rounded-lg bg-signal-soft px-3 py-2 text-sm font-semibold hover:bg-signal"
        >
          <Inbox aria-hidden className="size-4" />
          {plural(tool.waitingRequests, "request")} waiting for your answer →
        </Link>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        <button className="btn" onClick={onEdit}>
          <Pencil aria-hidden className="size-4" />
          Edit
        </button>
        {tool.hasApprovedLoan ? (
          // Say why it can't be removed, instead of letting the click fail.
          <span className="text-xs text-muted">Can be removed once its approved loan is returned.</span>
        ) : (
          <ConfirmButton
            danger
            label={
              <>
                <Trash2 aria-hidden className="size-4" />
                Remove
              </>
            }
            title={`Remove "${tool.name}"?`}
            body={
              tool.waitingRequests > 0
                ? `It disappears from the board, and the ${plural(tool.waitingRequests, "waiting request")} will be declined with an email.`
                : "It disappears from the board. Past loans stay in everyone's history."
            }
            confirmLabel="Remove listing"
            success="Listing removed"
            onConfirm={() => remove({ toolId: tool._id })}
          />
        )}
      </div>
    </li>
  );
}

function ToolForm({ tool, onDone }: { tool?: Tool; onDone: () => void }) {
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const { run, busy, message } = useAction();
  const [category, setCategory] = useState<Category>(tool?.category ?? "power_tools");
  const [description, setDescription] = useState(tool?.description ?? "");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const fields = {
      name: String(form.get("name")),
      category,
      condition: form.get("condition") as Condition,
      description,
    };
    const ok = await run(
      () => (tool ? update({ toolId: tool._id, ...fields }) : create(fields)),
      tool ? "Changes saved" : `${fields.name} is on the board`,
    );
    if (ok) onDone();
  };

  return (
    <form onSubmit={submit} className="mt-5 grid gap-5">
      <label className="label">
        What is it?
        <input className="field" name="name" required minLength={2} maxLength={60} defaultValue={tool?.name} placeholder="e.g. Cordless drill" autoFocus />
      </label>

      <fieldset>
        <legend className="label">Category</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(CATEGORIES) as Category[]).map((key) => (
            <button
              type="button"
              key={key}
              className="chip"
              aria-pressed={category === key}
              onClick={() => setCategory(key)}
            >
              <CategoryGlyph category={key} className="size-4" />
              {CATEGORIES[key]}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="label">
        Condition
        <select className="field" name="condition" defaultValue={tool?.condition ?? "good"}>
          {Object.entries(CONDITIONS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <label className="label">
        Short description
        <span className="block text-xs font-normal text-muted">What&rsquo;s included, and anything a borrower should know.</span>
        <textarea
          className="field"
          required
          maxLength={300}
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. 18V with two batteries and a bit set."
        />
        <span className="mt-1 block text-right text-xs font-normal text-muted">{description.length}/300</span>
      </label>

      {message}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={onDone}>
          Cancel
        </button>
        <button className="btn btn-primary" disabled={busy}>
          {tool ? "Save changes" : "List this tool"}
        </button>
      </div>
    </form>
  );
}

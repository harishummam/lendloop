"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState, type FormEvent } from "react";
import { api } from "@convex/_generated/api";
import { CATEGORIES, CONDITIONS, type Category, type Condition } from "@/lib/labels";
import { Badge, Empty, Loading, useAction } from "./ui";

type Tool = FunctionReturnType<typeof api.tools.mine>[number];

export function MyListings() {
  const tools = useQuery(api.tools.mine);
  const [adding, setAdding] = useState(false);
  return (
    <>
      {adding ? (
        <div className="card mt-5">
          <ToolForm onDone={() => setAdding(false)} />
        </div>
      ) : (
        <button className="btn btn-primary mt-5" onClick={() => setAdding(true)}>
          List a tool
        </button>
      )}
      {!tools ? (
        <Loading />
      ) : tools.length === 0 ? (
        <Empty>You haven&rsquo;t listed anything yet.</Empty>
      ) : (
        <ul className="mt-5 grid items-start gap-4 sm:grid-cols-2">
          {tools.map((tool) => (
            <Listing key={tool._id} tool={tool} />
          ))}
        </ul>
      )}
    </>
  );
}

function Listing({ tool }: { tool: Tool }) {
  const [editing, setEditing] = useState(false);
  const remove = useMutation(api.tools.remove);
  const { run, busy, message } = useAction();
  if (editing) {
    return (
      <li className="card">
        <ToolForm tool={tool} onDone={() => setEditing(false)} />
      </li>
    );
  }
  return (
    <li className="card">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-xl font-semibold wrap-anywhere">{tool.name}</h2>
        {tool.onLoan ? <Badge>On loan</Badge> : <Badge tone="good">Available</Badge>}
      </div>
      <p className="mt-1 text-sm text-muted">
        {CATEGORIES[tool.category]}, {CONDITIONS[tool.condition].toLowerCase()}
      </p>
      <p className="mt-3 wrap-anywhere">{tool.description}</p>
      {message}
      <div className="mt-4 flex gap-2">
        <button className="btn" onClick={() => setEditing(true)}>
          Edit
        </button>
        <button
          className="btn btn-danger"
          disabled={busy}
          onClick={() => {
            if (confirm(`Remove "${tool.name}"? Waiting requests will be declined.`)) {
              void run(() => remove({ toolId: tool._id }));
            }
          }}
        >
          Remove
        </button>
      </div>
    </li>
  );
}

function ToolForm({ tool, onDone }: { tool?: Tool; onDone: () => void }) {
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const { run, busy, message } = useAction();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const fields = {
      name: String(form.get("name")),
      category: form.get("category") as Category,
      condition: form.get("condition") as Condition,
      description: String(form.get("description")),
    };
    const ok = await run(() =>
      tool ? update({ toolId: tool._id, ...fields }) : create(fields),
    );
    if (ok) onDone();
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <label className="label">
        Name
        <input className="field" name="name" required minLength={2} maxLength={60} defaultValue={tool?.name} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="label">
          Category
          <select className="field" name="category" defaultValue={tool?.category}>
            {Object.entries(CATEGORIES).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="label">
          Condition
          <select className="field" name="condition" defaultValue={tool?.condition ?? "good"}>
            {Object.entries(CONDITIONS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="label">
        Short description
        <textarea className="field" name="description" required maxLength={300} rows={3} defaultValue={tool?.description} />
      </label>
      {message}
      <div className="flex gap-2">
        <button className="btn btn-primary" disabled={busy}>
          {tool ? "Save changes" : "List this tool"}
        </button>
        <button type="button" className="btn" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

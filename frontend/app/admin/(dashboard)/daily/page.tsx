"use client";

import { useEffect, useState } from "react";
import { Field, Input, Notice, PageHeader, Spinner, Textarea, Toggle } from "@/components/admin/ui";
import { adminFetch } from "@/lib/adminApi";
import type { DailyEntry } from "@/lib/types";

export default function AdminDailyPage() {
  const [entries, setEntries] = useState<DailyEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [adding, setAdding] = useState(false);

  const load = () => {
    adminFetch<DailyEntry[]>("/daily-verses")
      .then(setEntries)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load daily verses."));
  };

  useEffect(load, []);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reference.trim()) return;
    setAdding(true);
    setError(null);
    try {
      const found = await adminFetch<{ reference: string; text: string }>(
        `/bible/lookup?reference=${encodeURIComponent(reference)}`,
      );
      const created = await adminFetch<DailyEntry>("/daily-verses", {
        method: "POST",
        body: JSON.stringify({ reference: found.reference, text: found.text, note }),
      });
      setEntries((current) => [...(current || []), created]);
      setReference("");
      setNote("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that verse.");
    } finally {
      setAdding(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Verse of the day"
        description="The home page and the daily reading rotate through this collection, one verse per day. Add a reference and the text is filled from the Scriptures automatically."
      />

      {error ? (
        <div className="mb-5">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}

      <form onSubmit={add} className="admin-card mb-6 p-5">
        <h2 className="font-display text-lg font-semibold text-slate-900">Add a verse</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Reference">
            <Input
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="e.g. Psalm 23:1-3"
            />
          </Field>
          <Field label="Optional note">
            <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="A short reflection line" />
          </Field>
          <button type="submit" disabled={adding || !reference.trim()} className="admin-btn-primary h-10 sm:h-[38px]">
            {adding ? "Looking up…" : "Add verse"}
          </button>
        </div>
      </form>

      {!entries ? (
        <div className="py-10">
          <Spinner />
        </div>
      ) : (
        <div className="space-y-4">
          {entries.map((entry, index) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              index={index}
              onSaved={(updated) =>
                setEntries((current) => (current || []).map((row) => (row.id === updated.id ? updated : row)))
              }
              onDeleted={(id) => setEntries((current) => (current || []).filter((row) => row.id !== id))}
            />
          ))}
          {entries.length === 0 ? (
            <div className="admin-card px-6 py-12 text-center text-sm text-slate-500">
              No verses yet. The site falls back to Yochanan 3:16 until you add one.
            </div>
          ) : null}
        </div>
      )}
    </>
  );
}

function EntryRow({
  entry,
  index,
  onSaved,
  onDeleted,
}: {
  entry: DailyEntry;
  index: number;
  onSaved: (entry: DailyEntry) => void;
  onDeleted: (id: number) => void;
}) {
  const [draft, setDraft] = useState({
    reference: entry.reference,
    text: entry.text,
    note: entry.note || "",
    active: Boolean(entry.active),
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const updated = await adminFetch<DailyEntry>(`/daily-verses/${entry.id}`, {
        method: "PATCH",
        body: JSON.stringify(draft),
      });
      onSaved(updated);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Remove this verse from the daily rotation?")) return;
    try {
      await adminFetch(`/daily-verses/${entry.id}`, { method: "DELETE" });
      onDeleted(entry.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
    }
  };

  return (
    <div className="admin-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <span className="flex h-7 w-7 items-center justify-center rounded bg-slate-100 text-xs font-semibold text-slate-500">
            {index + 1}
          </span>
          <span className="text-sm font-medium text-slate-700">{entry.reference}</span>
          <span className={`text-[11px] font-semibold uppercase tracking-wider ${draft.active ? "text-emerald-600" : "text-slate-400"}`}>
            {draft.active ? "In rotation" : "Paused"}
          </span>
          {saved ? <span className="text-[11px] text-emerald-600">Saved</span> : null}
        </div>
        <div className="flex items-center gap-3">
          <Toggle label="" checked={draft.active} onChange={(value) => setDraft({ ...draft, active: value })} />
          <button type="button" onClick={remove} className="min-h-10 px-1 text-xs text-red-500 hover:underline">
            Delete
          </button>
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Reference">
          <Input value={draft.reference} onChange={(event) => setDraft({ ...draft, reference: event.target.value })} />
        </Field>
        <Field label="Note">
          <Input value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} />
        </Field>
        <Field label="Verse text" className="sm:col-span-2">
          <Textarea rows={3} value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} />
        </Field>
      </div>

      {error ? (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}

      <div className="mt-3 flex justify-end">
        <button type="button" onClick={save} disabled={saving} className="admin-btn-primary">
          {saving ? "Saving…" : "Save verse"}
        </button>
      </div>
    </div>
  );
}

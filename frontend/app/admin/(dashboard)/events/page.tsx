"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Field, Input, Notice, PageHeader, Select, Spinner, Textarea, Toggle } from "@/components/admin/ui";
import { adminFetch } from "@/lib/adminApi";
import type { AdminEvent } from "@/lib/types";

type Draft = {
  title: string;
  kind: string;
  recurrence: string;
  starts_at: string;
  ends_at: string;
  location: string;
  url: string;
  description: string;
  published: boolean;
};

const BLANK: Draft = {
  title: "",
  kind: "in_person",
  recurrence: "weekly",
  starts_at: "",
  ends_at: "",
  location: "",
  url: "",
  description: "",
  published: true,
};

const blink = "h-10";

function eventPayload(draft: Draft) {
  return {
    ...draft,
    ends_at: draft.ends_at || null,
  };
}

export default function AdminEventsPage() {
  const [events, setEvents] = useState<AdminEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    adminFetch<AdminEvent[]>("/events")
      .then(setEvents)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the gatherings."));
  }, []);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.title.trim() || !draft.starts_at) return;
    setAdding(true);
    setError(null);
    try {
      const created = await adminFetch<AdminEvent>("/events", {
        method: "POST",
        body: JSON.stringify(eventPayload(draft)),
      });
      setEvents((current) => [...(current || []), created].sort((a, b) => a.starts_at.localeCompare(b.starts_at)));
      setDraft(BLANK);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that gathering.");
    } finally {
      setAdding(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Gatherings & events"
        description="Every in-person and digital gathering on the public calendar. Weekly events repeat on the weekday of the first date you enter, and the Hebrew calendar is computed from them."
        actions={
          <Link href="/events" target="_blank" className="admin-btn-quiet">
            View the calendar
          </Link>
        }
      />

      {error ? (
        <div className="mb-5">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}

      <form onSubmit={add} className="admin-card mb-6 p-5">
        <h2 className="font-display text-lg font-semibold text-slate-900">Add a gathering</h2>
        <p className="mt-1 text-xs text-slate-400">
          For a weekly Zoom or in-person meeting, enter any upcoming date and choose Every week. Leave the join
          link empty until you have it; the public page tells visitors the link comes with the announcement.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Title">
            <Input
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              placeholder="e.g. Shabbat Service"
            />
          </Field>
          <Field label="Kind">
            <Select value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value })}>
              <option value="in_person">In person</option>
              <option value="digital">Digital</option>
            </Select>
          </Field>
          <Field label="Starts">
            <Input
              type="datetime-local"
              value={draft.starts_at}
              onChange={(event) => setDraft({ ...draft, starts_at: event.target.value })}
            />
          </Field>
          <Field label="Ends (optional)">
            <Input
              type="datetime-local"
              value={draft.ends_at}
              onChange={(event) => setDraft({ ...draft, ends_at: event.target.value })}
            />
          </Field>
          <Field label="Repeat">
            <Select
              value={draft.recurrence}
              onChange={(event) => setDraft({ ...draft, recurrence: event.target.value })}
            >
              <option value="once">Once</option>
              <option value="weekly">Every week</option>
            </Select>
          </Field>
          <Field label="Location">
            <Input
              value={draft.location}
              onChange={(event) => setDraft({ ...draft, location: event.target.value })}
              placeholder="Room, address, or Online"
            />
          </Field>
          <Field label="Zoom link" hint="Paste the Zoom or web meeting link so visitors can click straight through.">
            <Input
              value={draft.url}
              onChange={(event) => setDraft({ ...draft, url: event.target.value })}
              placeholder="https://zoom.us/j/..."
            />
          </Field>
          <Field label="Description" className="sm:col-span-2">
            <Textarea
              rows={3}
              value={draft.description}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              placeholder="What happens when you gather, and what should a visitor expect?"
            />
          </Field>
        </div>
        <div className="mt-4 flex items-center justify-between gap-4">
          <Toggle
            label="Published"
            checked={draft.published}
            onChange={(value) => setDraft({ ...draft, published: value })}
          />
          <button
            type="submit"
            disabled={adding || !draft.title.trim() || !draft.starts_at}
            className={`admin-btn-primary ${blink}`}
          >
            {adding ? "Adding…" : "Add gathering"}
          </button>
        </div>
      </form>

      {!events ? (
        <div className="py-10">
          <Spinner />
        </div>
      ) : (
        <div className="space-y-4">
          {events.map((event) => (
            <EventRow
              key={event.id}
              event={event}
              onSaved={(updated) =>
                setEvents((current) =>
                  (current || [])
                    .map((row) => (row.id === updated.id ? updated : row))
                    .sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
                )
              }
              onDeleted={(id) => setEvents((current) => (current || []).filter((row) => row.id !== id))}
            />
          ))}
          {events.length === 0 ? (
            <div className="admin-card px-6 py-12 text-center text-sm text-slate-500">
              No gatherings yet. Add the weekly Sabbath, the Torah study, or the prayer call above.
            </div>
          ) : null}
        </div>
      )}
    </>
  );
}

function EventRow({
  event,
  onSaved,
  onDeleted,
}: {
  event: AdminEvent;
  onSaved: (event: AdminEvent) => void;
  onDeleted: (id: number) => void;
}) {
  const [draft, setDraft] = useState<Draft>({
    title: event.title,
    kind: event.kind,
    recurrence: event.recurrence,
    starts_at: event.starts_at,
    ends_at: event.ends_at || "",
    location: event.location,
    url: event.url,
    description: event.description,
    published: Boolean(event.published),
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const weekday = new Date(event.starts_at).toLocaleDateString("en", { weekday: "long" });
  const time = new Date(event.starts_at)
    .toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" })
    .replace(/\u202f/g, " ");

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const updated = await adminFetch<AdminEvent>(`/events/${event.id}`, {
        method: "PATCH",
        body: JSON.stringify(eventPayload(draft)),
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
    if (!window.confirm("Remove this gathering from the calendar?")) return;
    try {
      await adminFetch(`/events/${event.id}`, { method: "DELETE" });
      onDeleted(event.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
    }
  };

  return (
    <div className="admin-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium text-slate-700">{event.title}</span>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {event.kind === "digital" ? "Digital" : "In person"}
          </span>
          <span className="text-[11px] uppercase tracking-wider text-slate-400">
            {event.recurrence === "weekly" ? `Every ${weekday} at ${time}` : event.starts_at.replace("T", " ")}
          </span>
          <span className={`text-[11px] font-semibold uppercase tracking-wider ${draft.published ? "text-emerald-600" : "text-slate-400"}`}>
            {draft.published ? "Published" : "Hidden"}
          </span>
          {saved ? <span className="text-[11px] text-emerald-600">Saved</span> : null}
        </div>
        <div className="flex items-center gap-3">
          <Toggle label="" checked={draft.published} onChange={(value) => setDraft({ ...draft, published: value })} />
          <button type="button" onClick={remove} className="flex min-h-10 items-center px-1 text-xs text-red-500 hover:underline">
            Delete
          </button>
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Title">
          <Input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
        </Field>
        <Field label="Kind">
          <Select value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value })}>
            <option value="in_person">In person</option>
            <option value="digital">Digital</option>
          </Select>
        </Field>
        <Field label="Starts">
          <Input
            type="datetime-local"
            value={draft.starts_at}
            onChange={(event) => setDraft({ ...draft, starts_at: event.target.value })}
          />
        </Field>
        <Field label="Ends (optional)">
          <Input
            type="datetime-local"
            value={draft.ends_at}
            onChange={(event) => setDraft({ ...draft, ends_at: event.target.value })}
          />
        </Field>
        <Field label="Repeat">
          <Select
            value={draft.recurrence}
            onChange={(event) => setDraft({ ...draft, recurrence: event.target.value })}
          >
            <option value="once">Once</option>
            <option value="weekly">Every week</option>
          </Select>
        </Field>
        <Field label="Location">
          <Input value={draft.location} onChange={(event) => setDraft({ ...draft, location: event.target.value })} />
        </Field>
        <Field label="Zoom link" className="sm:col-span-1">
          <Input value={draft.url} onChange={(event) => setDraft({ ...draft, url: event.target.value })} />
        </Field>
        <Field label="Description" className="sm:col-span-2">
          <Textarea
            rows={3}
            value={draft.description}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />
        </Field>
      </div>

      {error ? (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}

      <div className="mt-3 flex justify-end">
        <button type="button" onClick={save} disabled={saving} className="admin-btn-primary">
          {saving ? "Saving…" : "Save gathering"}
        </button>
      </div>
    </div>
  );
}

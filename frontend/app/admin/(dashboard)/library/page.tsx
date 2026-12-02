"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Field, Input, Notice, PageHeader, Select, Spinner, Textarea, Toggle } from "@/components/admin/ui";
import { adminFetch } from "@/lib/adminApi";
import type { AdminVideo } from "@/lib/types";

type Draft = {
  title: string;
  url: string;
  speaker: string;
  category: string;
  description: string;
  summary: string;
  body: string;
  published: boolean;
};

const BLANK: Draft = {
  title: "",
  url: "",
  speaker: "",
  category: "Teaching",
  description: "",
  summary: "",
  body: "",
  published: true,
};

const CATEGORIES = ["Teaching", "Sermon", "Study", "Music", "Testimony"];

function videoPayload(draft: Draft) {
  return { ...draft };
}

export default function AdminLibraryPage() {
  const [videos, setVideos] = useState<AdminVideo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    adminFetch<AdminVideo[]>("/videos")
      .then(setVideos)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the library."));
  }, []);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.title.trim()) return;
    setAdding(true);
    setError(null);
    try {
      const created = await adminFetch<AdminVideo>("/videos", {
        method: "POST",
        body: JSON.stringify(videoPayload(draft)),
      });
      setVideos((current) => [created, ...(current || [])]);
      setDraft(BLANK);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that video.");
    } finally {
      setAdding(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Video library"
        description="The public shelf at /library. Add a teaching, sermon or study with its video link, and members of the community can open it straight from the site."
        actions={
          <Link href="/library" target="_blank" className="admin-btn-quiet">
            View the library
          </Link>
        }
      />

      {error ? (
        <div className="mb-5">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}

      <form onSubmit={add} className="admin-card mb-6 p-5">
        <h2 className="font-display text-lg font-semibold text-slate-900">Add a video</h2>
        <p className="mt-1 text-xs text-slate-400">
          Paste the link to the teaching wherever it lives, such as YouTube, Vimeo or the ministry
          archive. The link opens in a new tab.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Title">
            <Input
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              placeholder="e.g. The Sabbath and the Covenant"
            />
          </Field>
          <Field label="Shelf">
            <Select
              value={draft.category}
              onChange={(event) => setDraft({ ...draft, category: event.target.value })}
            >
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Video link" hint="A full web address, starting with https://">
            <Input
              value={draft.url}
              onChange={(event) => setDraft({ ...draft, url: event.target.value })}
              placeholder="https://www.youtube.com/watch?v=..."
            />
          </Field>
          <Field label="Speaker (optional)">
            <Input
              value={draft.speaker}
              onChange={(event) => setDraft({ ...draft, speaker: event.target.value })}
              placeholder="Who teaches this session?"
            />
          </Field>
          <Field label="Description" className="sm:col-span-2">
            <Textarea
              rows={2}
              value={draft.description}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              placeholder="What does the teaching cover, and who is it for?"
            />
          </Field>
          <Field
            label="Preview"
            hint="The short version shown on the library card and at the top of the article."
            className="sm:col-span-2"
          >
            <Textarea
              rows={2}
              maxLength={600}
              value={draft.summary}
              onChange={(event) => setDraft({ ...draft, summary: event.target.value })}
              placeholder="Two sentences that make someone want to read it."
            />
          </Field>
          <Field
            label="Article notes"
            hint="The full written teaching. Blank lines make paragraphs; start a line with ## for a heading or - for a list."
            className="sm:col-span-2"
          >
            <Textarea
              rows={8}
              value={draft.body}
              onChange={(event) => setDraft({ ...draft, body: event.target.value })}
              placeholder="Write the teaching out, or paste the transcript."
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
            disabled={adding || !draft.title.trim()}
            className="admin-btn-primary h-10"
          >
            {adding ? "Adding…" : "Add video"}
          </button>
        </div>
      </form>

      {!videos ? (
        <div className="py-10">
          <Spinner />
        </div>
      ) : (
        <div className="space-y-4">
          {videos.map((video) => (
            <VideoRow
              key={video.id}
              video={video}
              onSaved={(updated) =>
                setVideos((current) =>
                  (current || []).map((row) => (row.id === updated.id ? updated : row)),
                )
              }
              onDeleted={(id) => setVideos((current) => (current || []).filter((row) => row.id !== id))}
            />
          ))}
          {videos.length === 0 ? (
            <div className="admin-card px-6 py-12 text-center text-sm text-slate-500">
              The library is empty. Add the first teaching above.
            </div>
          ) : null}
        </div>
      )}
    </>
  );
}

function VideoRow({
  video,
  onSaved,
  onDeleted,
}: {
  video: AdminVideo;
  onSaved: (video: AdminVideo) => void;
  onDeleted: (id: number) => void;
}) {
  const [draft, setDraft] = useState<Draft>({
    title: video.title,
    url: video.url,
    speaker: video.speaker,
    category: video.category,
    description: video.description,
    summary: video.summary,
    body: video.body,
    published: Boolean(video.published),
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const updated = await adminFetch<AdminVideo>(`/videos/${video.id}`, {
        method: "PATCH",
        body: JSON.stringify(videoPayload(draft)),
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
    if (!window.confirm("Remove this video from the library?")) return;
    try {
      await adminFetch(`/videos/${video.id}`, { method: "DELETE" });
      onDeleted(video.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
    }
  };

  return (
    <div className="admin-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium text-slate-700">{video.title}</span>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {video.category}
          </span>
          <span
            className={`text-[11px] font-semibold uppercase tracking-wider ${
              draft.published ? "text-emerald-600" : "text-slate-400"
            }`}
          >
            {draft.published ? "Published" : "Hidden"}
          </span>
          {saved ? <span className="text-[11px] text-emerald-600">Saved</span> : null}
        </div>
        <div className="flex items-center gap-3">
          {video.slug ? (
            <Link
              href={`/library/teachings/${video.slug}`}
              target="_blank"
              className="flex min-h-10 items-center text-xs text-slate-500 hover:underline"
            >
              Read page
            </Link>
          ) : null}
          <Toggle
            label=""
            checked={draft.published}
            onChange={(value) => setDraft({ ...draft, published: value })}
          />
          <button type="button" onClick={remove} className="flex min-h-10 items-center px-1 text-xs text-red-500 hover:underline">
            Delete
          </button>
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Title">
          <Input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
        </Field>
        <Field label="Shelf">
          <Select
            value={draft.category}
            onChange={(event) => setDraft({ ...draft, category: event.target.value })}
          >
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Video link">
          <Input value={draft.url} onChange={(event) => setDraft({ ...draft, url: event.target.value })} />
        </Field>
        <Field label="Speaker">
          <Input
            value={draft.speaker}
            onChange={(event) => setDraft({ ...draft, speaker: event.target.value })}
          />
        </Field>
        <Field label="Description" className="sm:col-span-2">
          <Textarea
            rows={2}
            value={draft.description}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />
        </Field>
        <Field label="Preview" className="sm:col-span-2">
          <Textarea
            rows={2}
            value={draft.summary}
            onChange={(event) => setDraft({ ...draft, summary: event.target.value })}
          />
        </Field>
        <Field label="Article notes" className="sm:col-span-2">
          <Textarea
            rows={8}
            value={draft.body}
            onChange={(event) => setDraft({ ...draft, body: event.target.value })}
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
          {saving ? "Saving…" : "Save video"}
        </button>
      </div>
    </div>
  );
}

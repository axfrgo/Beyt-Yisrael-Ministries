"use client";

import { useEffect, useRef, useState } from "react";
import { adminFetch, uploadMedia } from "@/lib/adminApi";
import { assetUrl } from "@/lib/config";
import type { Media } from "@/lib/types";
import { EmptyState, Notice, PageHeader, Spinner } from "@/components/admin/ui";

export default function AdminMediaPage() {
  const [items, setItems] = useState<Media[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [alts, setAlts] = useState<Record<number, string>>({});
  const [copied, setCopied] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = () => {
    adminFetch<Media[]>("/media")
      .then((data) => {
        setItems(data);
        setAlts(Object.fromEntries(data.map((item) => [item.id, item.alt])));
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load media."));
  };

  useEffect(load, []);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const created = await uploadMedia(file, file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
      setItems((current) => [created, ...(current || [])]);
      setAlts((current) => ({ ...current, [created.id]: created.alt }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const saveAlt = async (item: Media) => {
    try {
      const updated = await adminFetch<Media>(`/media/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ alt: alts[item.id] ?? "" }),
      });
      setItems((current) => (current || []).map((row) => (row.id === updated.id ? updated : row)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the alt text.");
    }
  };

  const remove = async (item: Media) => {
    if (!window.confirm("Delete this image? Any page using it will lose the picture.")) return;
    try {
      await adminFetch(`/media/${item.id}`, { method: "DELETE" });
      setItems((current) => (current || []).filter((row) => row.id !== item.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the image.");
    }
  };

  const copyUrl = async (item: Media) => {
    try {
      await navigator.clipboard.writeText(assetUrl(item.url));
      setCopied(item.id);
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      setError("The browser blocked clipboard access.");
    }
  };

  return (
    <>
      <PageHeader
        title="Media library"
        description="Upload the images used across the site. Give each image descriptive alt text so the site stays accessible."
        actions={
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(event) => upload(event.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="admin-btn-primary"
            >
              {uploading ? "Uploading…" : "Upload image"}
            </button>
          </>
        }
      />

      {error ? (
        <div className="mb-5">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}

      {!items ? (
        <div className="py-10">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <EmptyState title="No images yet" action={<button type="button" onClick={() => fileRef.current?.click()} className="admin-btn-primary">Upload your first image</button>}>
          JPEG, PNG, WEBP or GIF, up to 10 MB.
        </EmptyState>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div key={item.id} className="admin-card overflow-hidden">
              <div className="aspect-[4/3] bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={assetUrl(item.url)} alt={item.alt} className="h-full w-full object-cover" loading="lazy" />
              </div>
              <div className="space-y-2 p-4">
                <p className="truncate text-xs text-slate-400">
                  {item.original_name || item.filename}
                  {item.width && item.height ? ` · ${item.width}×${item.height}` : ""}
                </p>
                <input
                  value={alts[item.id] ?? ""}
                  onChange={(event) => setAlts((current) => ({ ...current, [item.id]: event.target.value }))}
                  placeholder="Alt text"
                  className="admin-input text-xs"
                />
                <div className="flex items-center justify-between pt-1">
                  <div className="flex gap-3">
                    <button type="button" onClick={() => saveAlt(item)} className="flex min-h-10 items-center text-xs font-medium text-slate-600 hover:text-slate-900">
                      Save alt
                    </button>
                    <button type="button" onClick={() => copyUrl(item)} className="flex min-h-10 items-center text-xs text-slate-500 hover:text-slate-800">
                      {copied === item.id ? "Copied!" : "Copy URL"}
                    </button>
                  </div>
                  <button type="button" onClick={() => remove(item)} className="flex min-h-10 items-center text-xs text-red-500 hover:underline">
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

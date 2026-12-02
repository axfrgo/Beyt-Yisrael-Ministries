"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { adminFetch, uploadMedia } from "@/lib/adminApi";
import { assetUrl, cn } from "@/lib/config";
import type { Media } from "@/lib/types";
import { Notice, Spinner } from "./ui";

export default function MediaPicker({
  open,
  onClose,
  onSelect,
  title = "Choose an image",
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (url: string, alt: string) => void;
  title?: string;
}) {
  const [items, setItems] = useState<Media[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [filter, setFilter] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await adminFetch<Media[]>("/media"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load media.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  useEffect(() => {
    if (!open) setFilter("");
  }, [open]);

  if (!open) return null;

  const visible = items.filter((item) => {
    const needle = filter.trim().toLowerCase();
    if (!needle) return true;
    return item.alt.toLowerCase().includes(needle) || (item.original_name || "").toLowerCase().includes(needle);
  });

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const alt = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
      const created = await uploadMedia(file, alt);
      setItems((current) => [created, ...current]);
      onSelect(created.url, created.alt);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4" role="dialog" aria-modal="true">
      <div className="flex max-h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-xl font-semibold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} className="admin-btn-quiet" aria-label="Close">
            Close
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-3">
          <input
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Filter by name or alt text…"
            className="admin-input max-w-xs"
          />
          <div className="ml-auto">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(event) => handleUpload(event.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="admin-btn-primary"
            >
              {uploading ? "Uploading…" : "Upload image"}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {error ? (
            <div className="mb-4">
              <Notice tone="error">{error}</Notice>
            </div>
          ) : null}
          {loading ? (
            <Spinner />
          ) : visible.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No images yet. Upload one to get started.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {visible.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item.url, item.alt);
                    onClose();
                  }}
                  className={cn(
                    "group overflow-hidden rounded-lg border border-slate-200 text-left transition hover:border-slate-400 hover:shadow-md",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={assetUrl(item.url)}
                    alt={item.alt}
                    className="h-28 w-full object-cover"
                    loading="lazy"
                  />
                  <span className="block truncate px-2.5 py-2 text-xs text-slate-600">{item.alt || item.filename}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
          Images are stored in the ministry media library and can be reused anywhere on the site.
        </p>
      </div>
    </div>
  );
}

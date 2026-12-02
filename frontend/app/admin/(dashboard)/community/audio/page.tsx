"use client";

import { useEffect, useState } from "react";
import { Notice, PageHeader, Spinner } from "@/components/admin/ui";
import { adminFetch } from "@/lib/adminApi";
import { AUDIO_KIND_LABELS, type AudioKind } from "@/lib/audio";

type AdminCreator = {
  id: number;
  display_name: string;
  bio: string;
  approved: number;
  username: string;
  email: string;
  created_at: string;
  items: number;
  approved_items: number;
};

type AdminAudio = {
  id: number;
  title: string;
  kind: AudioKind;
  category: string;
  audio_url: string;
  status: string;
  plays: number;
  created_at: string;
  display_name: string;
  username: string;
};

export default function AdminAudioPage() {
  const [creators, setCreators] = useState<AdminCreator[] | null>(null);
  const [items, setItems] = useState<AdminAudio[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [people, audio] = await Promise.all([
        adminFetch<AdminCreator[]>("/community/audio/creators"),
        adminFetch<AdminAudio[]>("/community/audio/items"),
      ]);
      setCreators(people);
      setItems(audio);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the audio library.");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const setApproval = async (creator: AdminCreator, approved: boolean) => {
    setBusy(true);
    try {
      await adminFetch(`/community/audio/creators/${creator.id}`, {
        method: "PATCH",
        body: JSON.stringify({ approved }),
      });
      await load();
      setSaved(`${creator.display_name} ${approved ? "approved" : "suspended"}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the creator approval.");
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (item: AdminAudio, status: string) => {
    setBusy(true);
    try {
      await adminFetch(`/community/audio/items/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the audio status.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item: AdminAudio) => {
    if (!window.confirm(`Delete "${item.title}"?`)) return;
    setBusy(true);
    try {
      await adminFetch(`/community/audio/items/${item.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the audio.");
    } finally {
      setBusy(false);
    }
  };

  if (!creators) {
    return (
      <div className="py-16">
        {error ? <Notice tone="error">{error}</Notice> : <Spinner label="Loading the audio library…" />}
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Community audio library"
        description="Approve the creators who may release music, podcasts, audio books and teachings, and review every piece."
      />

      <div className="space-y-6 pb-10">
        {error ? <Notice tone="error">{error}</Notice> : null}
        {saved ? <Notice tone="success">{saved}</Notice> : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="admin-card p-5">
            <p className="admin-label">Creators</p>
            <p className="mt-1 font-display text-2xl font-semibold text-slate-900">{creators.length}</p>
          </div>
          <div className="admin-card p-5">
            <p className="admin-label">Waiting for approval</p>
            <p className="mt-1 font-display text-2xl font-semibold text-slate-900">
              {creators.filter((creator) => !creator.approved).length}
            </p>
          </div>
          <div className="admin-card p-5">
            <p className="admin-label">Audio pieces</p>
            <p className="mt-1 font-display text-2xl font-semibold text-slate-900">{items.length}</p>
          </div>
        </div>

        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Creators</h2>
          {creators.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No member has opened a creator profile yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {creators.map((creator) => (
                <li key={creator.id} className="flex flex-wrap items-start justify-between gap-3 border border-slate-200 p-4">
                  <div>
                    <p className="font-medium text-slate-900">
                      {creator.display_name} <span className="text-xs text-slate-400">@{creator.username}</span>
                    </p>
                    <p className="text-xs text-slate-400">
                      {creator.email} · {creator.items} pieces, {creator.approved_items} published
                    </p>
                    {creator.bio ? <p className="mt-1 text-sm text-slate-600">{creator.bio}</p> : null}
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={
                        creator.approved
                          ? "text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-600"
                          : "text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-600"
                      }
                    >
                      {creator.approved ? "Approved" : "Waiting"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setApproval(creator, !creator.approved)}
                      disabled={busy}
                      className="admin-btn-quiet"
                    >
                      {creator.approved ? "Suspend" : "Approve"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Audio pieces</h2>
          {items.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">Nothing has been shared yet.</p>
          ) : (
            <>
            <div className="mt-4 space-y-3 md:hidden">
              {items.map((item) => (
                <div key={item.id} className="rounded-md border border-slate-200 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">{item.title}</p>
                      <p className="text-xs text-slate-400">
                        {item.display_name} @{item.username} · {AUDIO_KIND_LABELS[item.kind] || item.kind}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] uppercase tracking-[0.12em] text-slate-400">
                      {item.plays} {item.plays === 1 ? "listen" : "listens"}
                    </span>
                  </div>
                  <audio controls preload="none" src={item.audio_url} className="mt-3 h-9 w-full" />
                  <div className="mt-3 flex items-center gap-2">
                    <select
                      value={item.status}
                      onChange={(event) => setStatus(item, event.target.value)}
                      className="admin-input flex-1 py-2 text-xs"
                      aria-label={`Status for ${item.title}`}
                    >
                      <option value="pending">In review</option>
                      <option value="approved">Published</option>
                      <option value="hidden">Hidden</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => remove(item)}
                      disabled={busy}
                      className="admin-btn-quiet px-3 py-2 text-xs text-red-600"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
                  <tr>
                    <th className="py-2">Piece</th>
                    <th className="py-2">Creator</th>
                    <th className="py-2">Kind</th>
                    <th className="py-2">Listen</th>
                    <th className="py-2">Status</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} className="border-t border-slate-100">
                      <td className="py-3">
                        <p className="font-medium text-slate-900">{item.title}</p>
                        <p className="text-xs text-slate-400">
                          {item.category ? `${item.category} · ` : ""}
                          {item.plays} {item.plays === 1 ? "listen" : "listens"}
                        </p>
                      </td>
                      <td className="py-3 text-slate-600">
                        {item.display_name}
                        <span className="block text-xs text-slate-400">@{item.username}</span>
                      </td>
                      <td className="py-3 text-slate-600">{AUDIO_KIND_LABELS[item.kind] || item.kind}</td>
                      <td className="py-3">
                        <audio controls preload="none" src={item.audio_url} className="h-9 w-56" />
                      </td>
                      <td className="py-3">
                        <select
                          value={item.status}
                          onChange={(event) => setStatus(item, event.target.value)}
                          className="admin-input py-1.5 text-xs"
                        >
                          <option value="pending">In review</option>
                          <option value="approved">Published</option>
                          <option value="hidden">Hidden</option>
                        </select>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => remove(item)}
                          disabled={busy}
                          className="text-xs text-red-500 hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}

"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import BlockEditor, { BLOCK_OPTIONS, defaultBlockData } from "@/components/admin/BlockEditor";
import MediaPicker from "@/components/admin/MediaPicker";
import {
  Badge,
  Field,
  Input,
  Notice,
  PageHeader,
  Select,
  Spinner,
  Textarea,
  Toggle,
} from "@/components/admin/ui";
import { adminFetch } from "@/lib/adminApi";
import { assetUrl } from "@/lib/config";
import type { Block, PageDetail } from "@/lib/types";

export default function PageEditorPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params?.id);
  const router = useRouter();

  const [page, setPage] = useState<PageDetail | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [newType, setNewType] = useState("rich_text");
  const [adding, setAdding] = useState(false);
  const [picker, setPicker] = useState(false);
  const [expandSignal, setExpandSignal] = useState<{ open: boolean; nonce: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminFetch<PageDetail>(`/pages/${id}`);
      setPage(data);
      setBlocks(data.blocks || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this page.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (Number.isFinite(id)) load();
  }, [id, load]);

  const updatePage = (patch: Partial<PageDetail>) => {
    setPage((current) => (current ? { ...current, ...patch } : current));
    setSavedAt(null);
  };

  const savePage = async () => {
    if (!page) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await adminFetch<PageDetail>(`/pages/${page.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: page.title,
          slug: page.slug,
          nav_label: page.nav_label,
          summary: page.summary,
          hero_kicker: page.hero_kicker,
          hero_title: page.hero_title,
          hero_subtitle: page.hero_subtitle,
          hero_image: page.hero_image,
          show_in_nav: Boolean(page.show_in_nav),
          nav_order: Number(page.nav_order) || 0,
          status: page.status,
          seo_title: page.seo_title,
          seo_description: page.seo_description,
        }),
      });
      setPage((current) => (current ? { ...current, ...updated } : current));
      setSavedAt(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the page.");
    } finally {
      setSaving(false);
    }
  };

  const addBlock = async () => {
    if (!page) return;
    setAdding(true);
    setError(null);
    try {
      const created = await adminFetch<Block>(`/pages/${page.id}/blocks`, {
        method: "POST",
        body: JSON.stringify({ type: newType, data: defaultBlockData(newType) }),
      });
      setBlocks((current) => [...current, created]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the block.");
    } finally {
      setAdding(false);
    }
  };

  const deleteBlock = async (blockId: number) => {
    try {
      await adminFetch(`/blocks/${blockId}`, { method: "DELETE" });
      setBlocks((current) => current.filter((block) => block.id !== blockId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the block.");
    }
  };

  const moveBlock = async (blockId: number, direction: -1 | 1) => {
    const index = blocks.findIndex((block) => block.id === blockId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    [next[index], next[target]] = [next[target], next[index]];
    setBlocks(next);
    try {
      await adminFetch(`/pages/${page?.id}/blocks/reorder`, {
        method: "POST",
        body: JSON.stringify({ ids: next.map((block) => block.id) }),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reorder the blocks.");
      load();
    }
  };

  const removePage = async () => {
    if (!page) return;
    if (!window.confirm(`Delete “${page.title}” and all of its content? This cannot be undone.`)) return;
    try {
      await adminFetch(`/pages/${page.id}`, { method: "DELETE" });
      router.push("/admin/pages");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the page.");
    }
  };

  if (loading) {
    return (
      <div className="py-16">
        <Spinner label="Loading the page…" />
      </div>
    );
  }

  if (!page) {
    return (
      <div className="admin-card px-6 py-12 text-center">
        <p className="font-display text-2xl text-slate-900">Page not found</p>
        <Link href="/admin/pages" className="admin-btn-quiet mt-5">
          Back to pages
        </Link>
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title={page.title || "Untitled page"}
        description={`Editing /${page.slug === "home" ? "" : page.slug}. Changes appear on the public site as soon as a block is saved.`}
        actions={
          <>
            <Link
              href={page.slug === "home" ? "/" : `/${page.slug}`}
              target="_blank"
              className="admin-btn-quiet"
            >
              View page ↗
            </Link>
            <button type="button" onClick={savePage} disabled={saving} className="admin-btn-primary">
              {saving ? "Saving…" : "Save page details"}
            </button>
          </>
        }
      />

      {error ? (
        <div className="mb-5">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}
      {savedAt ? (
        <div className="mb-5">
          <Notice tone="success">Page details saved at {savedAt}.</Notice>
        </div>
      ) : null}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Content blocks <span className="text-base font-normal text-slate-400">({blocks.length})</span>
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setExpandSignal({ open: true, nonce: Date.now() })}
                className="admin-btn-quiet px-2.5 py-1 text-xs"
              >
                Expand all
              </button>
              <button
                type="button"
                onClick={() => setExpandSignal({ open: false, nonce: Date.now() })}
                className="admin-btn-quiet px-2.5 py-1 text-xs"
              >
                Collapse all
              </button>
              <Select value={newType} onChange={(event) => setNewType(event.target.value)} className="w-40 text-xs">
                {BLOCK_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
              <button type="button" onClick={addBlock} disabled={adding} className="admin-btn-gold">
                {adding ? "Adding…" : "+ Add block"}
              </button>
            </div>
          </div>

          <p className="mb-3 text-sm text-slate-500">
            Each block is a section of the public page. Choose <strong className="font-medium text-slate-700">Edit content</strong> to change its words, image or link, then save that block.
          </p>

          <div className="space-y-3">
            {blocks.map((block, index) => (
              <BlockEditor
                key={block.id}
                block={block}
                index={index}
                total={blocks.length}
                expandSignal={expandSignal}
                onSaved={(updated) => setBlocks((current) => current.map((item) => (item.id === updated.id ? updated : item)))}
                onDelete={deleteBlock}
                onMove={moveBlock}
              />
            ))}
            {blocks.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 px-6 py-14 text-center">
                <p className="font-display text-xl text-slate-800">This page is empty</p>
                <p className="mt-2 text-sm text-slate-500">Add a block above to start building the page.</p>
              </div>
            ) : null}
          </div>

          <p className="mt-4 text-xs text-slate-400">
            Use the arrows to reorder blocks. Expand all opens every block at once. Each block must be saved
            individually before it appears on the public site.
          </p>
        </div>

        <div className="space-y-5 lg:sticky lg:top-6 lg:self-start">
          <section className="admin-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">Page details</h2>
              <Badge tone={page.status === "published" ? "green" : "neutral"}>{page.status}</Badge>
            </div>
            <div className="mt-4 space-y-3">
              <Field label="Title">
                <Input value={page.title} onChange={(event) => updatePage({ title: event.target.value })} />
              </Field>
              <Field label="URL slug" hint={page.slug === "home" ? "The home page slug should stay “home”." : undefined}>
                <Input value={page.slug} onChange={(event) => updatePage({ slug: event.target.value })} />
              </Field>
              <Field label="Navigation label">
                <Input
                  value={page.nav_label || ""}
                  onChange={(event) => updatePage({ nav_label: event.target.value })}
                />
              </Field>
              <Field label="Summary" hint="Used as the page description in search engines.">
                <Textarea
                  rows={2}
                  value={page.summary || ""}
                  onChange={(event) => updatePage({ summary: event.target.value })}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Status">
                  <Select value={page.status} onChange={(event) => updatePage({ status: event.target.value })}>
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </Select>
                </Field>
                <Field label="Nav order">
                  <Input
                    type="number"
                    value={page.nav_order}
                    onChange={(event) => updatePage({ nav_order: Number(event.target.value) })}
                  />
                </Field>
              </div>
              <Toggle
                label="Show in navigation"
                checked={Boolean(page.show_in_nav)}
                onChange={(value) => updatePage({ show_in_nav: value ? 1 : 0 })}
              />
            </div>
          </section>

          <section className="admin-card p-5">
            <h2 className="font-display text-lg font-semibold text-slate-900">Page hero</h2>
            <div className="mt-4 space-y-3">
              <Field label="Kicker">
                <Input
                  value={page.hero_kicker || ""}
                  onChange={(event) => updatePage({ hero_kicker: event.target.value })}
                />
              </Field>
              <Field label="Hero title">
                <Input
                  value={page.hero_title || ""}
                  onChange={(event) => updatePage({ hero_title: event.target.value })}
                />
              </Field>
              <Field label="Hero subtitle">
                <Textarea
                  rows={3}
                  value={page.hero_subtitle || ""}
                  onChange={(event) => updatePage({ hero_subtitle: event.target.value })}
                />
              </Field>
              <div>
                <span className="admin-label">Hero image</span>
                <div className="flex items-center gap-3">
                  <div className="h-16 w-24 overflow-hidden rounded border border-slate-200 bg-slate-100">
                    {page.hero_image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={assetUrl(page.hero_image)} alt="" className="h-full w-full object-cover" />
                    ) : null}
                  </div>
                  <div className="flex flex-col gap-1">
                    <button type="button" onClick={() => setPicker(true)} className="admin-btn-quiet px-2.5 py-1 text-xs">
                      Choose image
                    </button>
                    {page.hero_image ? (
                      <button
                        type="button"
                        onClick={() => updatePage({ hero_image: "" })}
                        className="flex min-h-10 items-center text-left text-xs text-red-500 hover:underline"
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="admin-card p-5">
            <h2 className="font-display text-lg font-semibold text-slate-900">Search engine</h2>
            <div className="mt-4 space-y-3">
              <Field label="SEO title">
                <Input value={page.seo_title || ""} onChange={(event) => updatePage({ seo_title: event.target.value })} />
              </Field>
              <Field label="SEO description">
                <Textarea
                  rows={3}
                  value={page.seo_description || ""}
                  onChange={(event) => updatePage({ seo_description: event.target.value })}
                />
              </Field>
            </div>
          </section>

          <button type="button" onClick={savePage} disabled={saving} className="admin-btn-primary w-full">
            {saving ? "Saving…" : "Save page details"}
          </button>

          {page.slug !== "home" ? (
            <button
              type="button"
              onClick={removePage}
              className="w-full rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-600 transition hover:bg-red-100"
            >
              Delete this page
            </button>
          ) : null}
        </div>
      </div>

      <MediaPicker
        open={picker}
        onClose={() => setPicker(false)}
        onSelect={(url) => updatePage({ hero_image: url })}
        title="Choose a hero image"
      />
    </>
  );
}

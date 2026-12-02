"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { adminFetch } from "@/lib/adminApi";
import type { AdminPageRow } from "@/lib/types";
import { Badge, EmptyState, Field, Input, Notice, PageHeader, Spinner } from "@/components/admin/ui";

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function AdminPagesPage() {
  const router = useRouter();
  const [pages, setPages] = useState<AdminPageRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const load = () => {
    adminFetch<AdminPageRow[]>("/pages")
      .then(setPages)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load pages."));
  };

  useEffect(load, []);

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const created = await adminFetch<{ id: number }>("/pages", {
        method: "POST",
        body: JSON.stringify({ title, slug: slug || slugify(title), status: "draft", nav_label: title }),
      });
      router.push(`/admin/pages/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the page.");
      setCreating(false);
    }
  };

  const remove = async (page: AdminPageRow) => {
    if (!window.confirm(`Delete “${page.title}”? Its content blocks will be removed with it.`)) return;
    try {
      await adminFetch(`/pages/${page.id}`, { method: "DELETE" });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the page.");
    }
  };

  return (
    <>
      <PageHeader
        title="Pages & copy"
        description="Every page on the public site is built from editable blocks. Add a page, rearrange its sections, or rewrite any paragraph."
        actions={
          <button type="button" onClick={() => setShowForm((value) => !value)} className="admin-btn-primary">
            {showForm ? "Cancel" : "+ New page"}
          </button>
        }
      />

      {error ? (
        <div className="mb-5">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}

      {showForm ? (
        <form onSubmit={create} className="admin-card mb-6 p-5">
          <h2 className="font-display text-lg font-semibold text-slate-900">New page</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Page title">
              <Input
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  setSlug(slugify(event.target.value));
                }}
                placeholder="e.g. Feasts of the LORD"
                autoFocus
              />
            </Field>
            <Field label="URL slug" hint="Used in the address: /your-slug">
              <Input value={slug} onChange={(event) => setSlug(slugify(event.target.value))} />
            </Field>
          </div>
          <div className="mt-4">
            <button type="submit" disabled={creating || !title.trim()} className="admin-btn-primary">
              {creating ? "Creating…" : "Create page"}
            </button>
          </div>
        </form>
      ) : null}

      {!pages ? (
        <div className="py-10">
          <Spinner />
        </div>
      ) : pages.length === 0 ? (
        <EmptyState title="No pages yet">Create your first page to begin.</EmptyState>
      ) : (
        <>
          <div className="admin-card divide-y divide-slate-100 md:hidden">
            {pages.map((page) => (
              <div key={page.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/admin/pages/${page.id}`} className="min-w-0 font-medium text-slate-800 hover:text-gold">
                    <span className="block truncate">{page.title}</span>
                    <span className="mt-0.5 block truncate text-xs text-slate-400">
                      /{page.slug === "home" ? "" : page.slug} · {page.block_count} block{page.block_count === 1 ? "" : "s"}
                    </span>
                  </Link>
                  <Badge tone={page.status === "published" ? "green" : "neutral"}>{page.status}</Badge>
                </div>
                <div className="mt-3 flex gap-2">
                  <Link
                    href={page.slug === "home" ? "/" : `/${page.slug}`}
                    target="_blank"
                    className="admin-btn-quiet flex-1 px-2 py-2 text-xs"
                  >
                    View
                  </Link>
                  <Link
                    href={`/admin/pages/${page.id}`}
                    className="admin-btn-primary flex-1 px-2 py-2 text-xs"
                  >
                    Edit
                  </Link>
                  {page.slug !== "home" ? (
                    <button
                      type="button"
                      onClick={() => remove(page)}
                      className="admin-btn-quiet flex-1 px-2 py-2 text-xs text-red-600"
                    >
                      Delete
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          <div className="admin-card hidden overflow-hidden md:block">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-left text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-3 font-semibold">Page</th>
                <th className="hidden px-5 py-3 font-semibold sm:table-cell">URL</th>
                <th className="hidden px-5 py-3 font-semibold md:table-cell">Blocks</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pages.map((page) => (
                <tr key={page.id} className="hover:bg-slate-50/60">
                  <td className="px-5 py-4">
                    <Link href={`/admin/pages/${page.id}`} className="font-medium text-slate-800 hover:text-gold">
                      {page.title}
                    </Link>
                    {page.nav_label ? <p className="mt-0.5 text-xs text-slate-400">Nav: {page.nav_label}</p> : null}
                  </td>
                  <td className="hidden px-5 py-4 text-slate-500 sm:table-cell">
                    /{page.slug === "home" ? "" : page.slug}
                  </td>
                  <td className="hidden px-5 py-4 md:table-cell">
                    <Link
                      href={`/admin/pages/${page.id}`}
                      className="text-xs font-medium text-slate-500 underline-offset-4 hover:text-gold hover:underline"
                    >
                      {page.block_count} block{page.block_count === 1 ? "" : "s"}
                    </Link>
                  </td>
                  <td className="px-5 py-4">
                    <Badge tone={page.status === "published" ? "green" : "neutral"}>{page.status}</Badge>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-3">
                      <Link
                        href={page.slug === "home" ? "/" : `/${page.slug}`}
                        target="_blank"
                        className="text-xs text-slate-400 hover:text-slate-700"
                      >
                        View
                      </Link>
                      <Link href={`/admin/pages/${page.id}`} className="text-xs font-medium text-slate-600 hover:text-slate-900">
                        Edit page &amp; blocks
                      </Link>
                      {page.slug !== "home" ? (
                        <button type="button" onClick={() => remove(page)} className="text-xs text-red-500 hover:underline">
                          Delete
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </>
      )}
    </>
  );
}

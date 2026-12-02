"use client";

import { useEffect, useState } from "react";
import { adminFetch } from "@/lib/adminApi";
import { assetUrl, cn } from "@/lib/config";
import type { Block, BlockData } from "@/lib/types";
import MediaPicker from "./MediaPicker";
import { Field, Input, Notice, Select, Textarea } from "./ui";

export const BLOCK_OPTIONS = [
  { value: "rich_text", label: "Paragraphs" },
  { value: "heading", label: "Heading" },
  { value: "scripture", label: "Scripture quote" },
  { value: "image", label: "Image" },
  { value: "image_text", label: "Image + text" },
  { value: "cards", label: "Cards" },
  { value: "cta", label: "Call to action" },
  { value: "quote", label: "Pull quote" },
  { value: "gallery", label: "Gallery" },
  { value: "faq", label: "Questions & answers" },
  { value: "divider", label: "Divider" },
];

export const BLOCK_LABELS: Record<string, string> = Object.fromEntries(
  BLOCK_OPTIONS.map((option) => [option.value, option.label]),
);

export function defaultBlockData(type: string): BlockData {
  switch (type) {
    case "heading":
      return { eyebrow: "", text: "New heading", level: 2 };
    case "rich_text":
      return { body: "Write your paragraphs here.\n\nSeparate paragraphs with a blank line.", width: "narrow", drop_cap: false };
    case "scripture":
      return { reference: "", text: "", note: "" };
    case "image":
      return { url: "", alt: "", caption: "", size: "inset" };
    case "image_text":
      return {
        eyebrow: "",
        heading: "New section",
        body: "Describe this part of the ministry's story.",
        url: "",
        alt: "",
        image_side: "left",
        button_label: "",
        button_href: "",
      };
    case "cards":
      return {
        eyebrow: "",
        heading: "New cards",
        items: [{ title: "First card", body: "A short description.", href: "" }],
      };
    case "cta":
      return {
        heading: "A call to action",
        body: "Invite visitors to take the next step.",
        button_label: "Learn more",
        button_href: "/contact",
        image: "",
      };
    case "quote":
      return { text: "A line worth remembering.", attribution: "" };
    case "gallery":
      return { heading: "Gallery", items: [{ url: "", alt: "", caption: "" }] };
    case "faq":
      return { heading: "Questions", items: [{ q: "A question?", a: "The answer." }] };
    default:
      return {};
  }
}

type PickerTarget = { kind: "url" } | { kind: "image" } | { kind: "gallery"; index: number } | null;

export default function BlockEditor({
  block,
  index,
  total,
  onSaved,
  onDelete,
  onMove,
  expandSignal,
}: {
  block: Block;
  index: number;
  total: number;
  onSaved: (block: Block) => void;
  onDelete: (id: number) => void;
  onMove: (id: number, direction: -1 | 1) => void;
  expandSignal?: { open: boolean; nonce: number } | null;
}) {
  const [data, setData] = useState<BlockData>(block.data ?? {});
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState<PickerTarget>(null);
  const [looking, setLooking] = useState(false);

  useEffect(() => {
    if (expandSignal) setOpen(expandSignal.open);
  }, [expandSignal]);

  const set = (key: string, value: any) => {
    setData((current) => ({ ...current, [key]: value }));
    setStatus(null);
  };

  const setItem = (key: string, itemIndex: number, field: string, value: any) => {
    setData((current) => {
      const items = Array.isArray(current[key]) ? [...current[key]] : [];
      items[itemIndex] = { ...items[itemIndex], [field]: value };
      return { ...current, [key]: items };
    });
    setStatus(null);
  };

  const addItem = (key: string, template: Record<string, any>) => {
    setData((current) => ({
      ...current,
      [key]: [...(Array.isArray(current[key]) ? current[key] : []), { ...template }],
    }));
    setStatus(null);
  };

  const removeItem = (key: string, itemIndex: number) => {
    setData((current) => ({
      ...current,
      [key]: (Array.isArray(current[key]) ? current[key] : []).filter(
        (_: unknown, i: number) => i !== itemIndex,
      ),
    }));
    setStatus(null);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const updated = await adminFetch<Block>(`/blocks/${block.id}`, {
        method: "PATCH",
        body: JSON.stringify({ data }),
      });
      onSaved(updated);
      setStatus("Saved");
      window.setTimeout(() => setStatus(null), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this block.");
    } finally {
      setSaving(false);
    }
  };

  const lookupScripture = async () => {
    if (!data.reference) return;
    setLooking(true);
    setError(null);
    try {
      const result = await adminFetch<{ reference: string; text: string }>(
        `/bible/lookup?reference=${encodeURIComponent(data.reference)}`,
      );
      setData((current) => ({ ...current, reference: result.reference, text: result.text }));
      setStatus(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not find that reference.");
    } finally {
      setLooking(false);
    }
  };

  const preview =
    data.text || data.heading || data.reference || (data.body ? String(data.body).slice(0, 60) : "") ||
    data.caption || "";

  const pickerValue =
    picker?.kind === "image"
      ? data.image
      : picker?.kind === "gallery"
        ? (data.items?.[picker.index]?.url ?? "")
        : data.url;

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-wrap items-start gap-3 px-4 py-3">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded bg-slate-100 text-[11px] font-semibold text-slate-500">
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              {BLOCK_LABELS[block.type] || block.type}
            </span>
            {status ? (
              <span className="text-[10.5px] font-medium text-emerald-600">{status}</span>
            ) : null}
          </div>
          <p className="mt-0.5 truncate text-sm text-slate-700">{preview || "Empty block"}</p>
        </div>
        <div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-1 sm:w-auto">
          <button
            type="button"
            onClick={() => onMove(block.id, -1)}
            disabled={index === 0}
            className="flex h-10 w-10 items-center justify-center rounded text-sm text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-25"
            aria-label="Move block up"
          >
            ↑
          </button>
          <button
            type="button"
            onClick={() => onMove(block.id, 1)}
            disabled={index === total - 1}
            className="flex h-10 w-10 items-center justify-center rounded text-sm text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-25"
            aria-label="Move block down"
          >
            ↓
          </button>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="admin-btn-quiet ml-1 px-2.5 py-1 text-xs"
          >
            {open ? "Close editor" : "Edit content"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Delete this block? This cannot be undone.")) onDelete(block.id);
            }}
            className="flex h-10 items-center rounded px-2 text-xs font-medium text-red-500 hover:bg-red-50"
          >
            Delete
          </button>
        </div>
      </div>

      {open ? (
        <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-4">
          <div className="space-y-3">
            {block.type === "heading" ? (
              <>
                <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
                  <Field label="Eyebrow (small label above)">
                    <Input value={data.eyebrow || ""} onChange={(event) => set("eyebrow", event.target.value)} />
                  </Field>
                  <Field label="Level">
                    <Select
                      value={String(data.level || 2)}
                      onChange={(event) => set("level", Number(event.target.value))}
                    >
                      <option value="2">Large heading</option>
                      <option value="3">Small heading</option>
                    </Select>
                  </Field>
                </div>
                <Field label="Heading text">
                  <Input value={data.text || ""} onChange={(event) => set("text", event.target.value)} />
                </Field>
              </>
            ) : null}

            {block.type === "rich_text" ? (
              <>
                <Field label="Paragraphs" hint="Leave a blank line between paragraphs.">
                  <Textarea rows={10} value={data.body || ""} onChange={(event) => set("body", event.target.value)} />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Width">
                    <Select value={data.width || "narrow"} onChange={(event) => set("width", event.target.value)}>
                      <option value="narrow">Narrow (centered, easy to read)</option>
                      <option value="wide">Wide</option>
                    </Select>
                  </Field>
                  <div className="flex items-end pb-2">
                    <label className="flex items-center gap-2 text-sm text-slate-600">
                      <input
                        type="checkbox"
                        checked={Boolean(data.drop_cap)}
                        onChange={(event) => set("drop_cap", event.target.checked)}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                      Decorative first letter
                    </label>
                  </div>
                </div>
              </>
            ) : null}

            {block.type === "scripture" ? (
              <>
                <div className="flex flex-wrap items-end gap-2">
                  <Field label="Reference" className="min-w-[200px] flex-1">
                    <Input
                      value={data.reference || ""}
                      onChange={(event) => set("reference", event.target.value)}
                      placeholder="e.g. Isaiah 56:7"
                    />
                  </Field>
                  <button type="button" onClick={lookupScripture} disabled={looking} className="admin-btn-quiet">
                    {looking ? "Looking up…" : "Fill from the Scriptures"}
                  </button>
                </div>
                <Field label="Verse text">
                  <Textarea rows={4} value={data.text || ""} onChange={(event) => set("text", event.target.value)} />
                </Field>
                <Field label="Small note (optional)">
                  <Input value={data.note || ""} onChange={(event) => set("note", event.target.value)} />
                </Field>
              </>
            ) : null}

            {block.type === "image" || block.type === "image_text" || block.type === "cta" ? (
              <>
                {block.type === "image_text" ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Eyebrow">
                      <Input value={data.eyebrow || ""} onChange={(event) => set("eyebrow", event.target.value)} />
                    </Field>
                    <Field label="Heading">
                      <Input value={data.heading || ""} onChange={(event) => set("heading", event.target.value)} />
                    </Field>
                  </div>
                ) : null}
                {block.type === "cta" ? (
                  <Field label="Heading">
                    <Input value={data.heading || ""} onChange={(event) => set("heading", event.target.value)} />
                  </Field>
                ) : null}
                {block.type === "image_text" || block.type === "cta" ? (
                  <Field label="Body copy">
                    <Textarea rows={3} value={data.body || ""} onChange={(event) => set("body", event.target.value)} />
                  </Field>
                ) : null}

                <ImageField
                  url={data.url}
                  alt={data.alt}
                  showAlt={block.type !== "cta"}
                  onPick={() => setPicker({ kind: "url" })}
                  onAlt={(value) => set("alt", value)}
                  onClear={() => set("url", "")}
                />

                {block.type === "image" ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Caption">
                      <Input value={data.caption || ""} onChange={(event) => set("caption", event.target.value)} />
                    </Field>
                    <Field label="Display size">
                      <Select value={data.size || "inset"} onChange={(event) => set("size", event.target.value)}>
                        <option value="inset">Contained</option>
                        <option value="full">Full width</option>
                      </Select>
                    </Field>
                  </div>
                ) : null}

                {block.type === "image_text" ? (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Image position">
                      <Select value={data.image_side || "left"} onChange={(event) => set("image_side", event.target.value)}>
                        <option value="left">Left</option>
                        <option value="right">Right</option>
                      </Select>
                    </Field>
                    <Field label="Button label">
                      <Input
                        value={data.button_label || ""}
                        onChange={(event) => set("button_label", event.target.value)}
                      />
                    </Field>
                    <Field label="Button link">
                      <Input
                        value={data.button_href || ""}
                        onChange={(event) => set("button_href", event.target.value)}
                        placeholder="/beliefs"
                      />
                    </Field>
                  </div>
                ) : null}

                {block.type === "cta" ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Button label">
                      <Input
                        value={data.button_label || ""}
                        onChange={(event) => set("button_label", event.target.value)}
                      />
                    </Field>
                    <Field label="Button link">
                      <Input
                        value={data.button_href || ""}
                        onChange={(event) => set("button_href", event.target.value)}
                        placeholder="/contact"
                      />
                    </Field>
                  </div>
                ) : null}
              </>
            ) : null}

            {block.type === "cards" ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Eyebrow">
                    <Input value={data.eyebrow || ""} onChange={(event) => set("eyebrow", event.target.value)} />
                  </Field>
                  <Field label="Heading">
                    <Input value={data.heading || ""} onChange={(event) => set("heading", event.target.value)} />
                  </Field>
                </div>
                <ItemsRepeater
                  items={data.items || []}
                  label="Cards"
                  onAdd={() => addItem("items", { title: "", body: "", href: "" })}
                  onRemove={(itemIndex) => removeItem("items", itemIndex)}
                  render={(item, itemIndex) => (
                    <>
                      <Input
                        value={item.title || ""}
                        onChange={(event) => setItem("items", itemIndex, "title", event.target.value)}
                        placeholder="Card title"
                      />
                      <Textarea
                        rows={2}
                        value={item.body || ""}
                        onChange={(event) => setItem("items", itemIndex, "body", event.target.value)}
                        placeholder="Short description"
                      />
                      <Input
                        value={item.href || ""}
                        onChange={(event) => setItem("items", itemIndex, "href", event.target.value)}
                        placeholder="Link (optional), e.g. /bible"
                      />
                    </>
                  )}
                />
              </>
            ) : null}

            {block.type === "quote" ? (
              <>
                <Field label="Quote">
                  <Textarea rows={3} value={data.text || ""} onChange={(event) => set("text", event.target.value)} />
                </Field>
                <Field label="Attribution">
                  <Input
                    value={data.attribution || ""}
                    onChange={(event) => set("attribution", event.target.value)}
                    placeholder="Deuteronomy 6:4"
                  />
                </Field>
              </>
            ) : null}

            {block.type === "gallery" ? (
              <>
                <Field label="Heading">
                  <Input value={data.heading || ""} onChange={(event) => set("heading", event.target.value)} />
                </Field>
                <ItemsRepeater
                  items={data.items || []}
                  label="Images"
                  onAdd={() => addItem("items", { url: "", alt: "", caption: "" })}
                  onRemove={(itemIndex) => removeItem("items", itemIndex)}
                  render={(item, itemIndex) => (
                    <>
                      <ImageField
                        url={item.url}
                        alt={item.alt}
                        showAlt={false}
                        onPick={() => setPicker({ kind: "gallery", index: itemIndex })}
                        onAlt={(value) => setItem("items", itemIndex, "alt", value)}
                        onClear={() => setItem("items", itemIndex, "url", "")}
                        compact
                      />
                      <Input
                        value={item.alt || ""}
                        onChange={(event) => setItem("items", itemIndex, "alt", event.target.value)}
                        placeholder="Alt text (describe the image)"
                      />
                      <Input
                        value={item.caption || ""}
                        onChange={(event) => setItem("items", itemIndex, "caption", event.target.value)}
                        placeholder="Caption (optional)"
                      />
                    </>
                  )}
                />
              </>
            ) : null}

            {block.type === "faq" ? (
              <>
                <Field label="Heading">
                  <Input value={data.heading || ""} onChange={(event) => set("heading", event.target.value)} />
                </Field>
                <ItemsRepeater
                  items={data.items || []}
                  label="Questions"
                  onAdd={() => addItem("items", { q: "", a: "" })}
                  onRemove={(itemIndex) => removeItem("items", itemIndex)}
                  render={(item, itemIndex) => (
                    <>
                      <Input
                        value={item.q || ""}
                        onChange={(event) => setItem("items", itemIndex, "q", event.target.value)}
                        placeholder="Question"
                      />
                      <Textarea
                        rows={2}
                        value={item.a || ""}
                        onChange={(event) => setItem("items", itemIndex, "a", event.target.value)}
                        placeholder="Answer"
                      />
                    </>
                  )}
                />
              </>
            ) : null}

            {block.type === "divider" ? (
              <p className="text-sm text-slate-500">A decorative gold divider. No settings needed.</p>
            ) : null}
          </div>

          {error ? (
            <div className="mt-3">
              <Notice tone="error">{error}</Notice>
            </div>
          ) : null}

          <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3">
            <span className="text-xs text-slate-400">Changes are saved per block.</span>
            <button type="button" onClick={save} disabled={saving} className="admin-btn-primary">
              {saving ? "Saving…" : "Save block"}
            </button>
          </div>
        </div>
      ) : null}

      <MediaPicker
        open={picker !== null}
        onClose={() => setPicker(null)}
        onSelect={(url, alt) => {
          if (picker?.kind === "gallery") {
            setItem("items", picker.index, "url", url);
            if (alt) setItem("items", picker.index, "alt", alt);
          } else if (picker?.kind === "image") {
            set("image", url);
          } else {
            set("url", url);
            if (alt) set("alt", alt);
          }
        }}
        title={picker?.kind === "image" ? "Choose a background image" : "Choose an image"}
      />
    </div>
  );
}

function ImageField({
  url,
  alt,
  showAlt = true,
  onPick,
  onAlt,
  onClear,
  compact = false,
}: {
  url?: string;
  alt?: string;
  showAlt?: boolean;
  onPick: () => void;
  onAlt: (value: string) => void;
  onClear: () => void;
  compact?: boolean;
}) {
  return (
    <div className={cn("rounded-md border border-slate-200 bg-white p-3", compact && "bg-slate-50")}>
      <div className="flex items-start gap-3">
        <div className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-100">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={assetUrl(url)} alt={alt || ""} className="h-full w-full object-cover" />
          ) : (
            <span className="text-[10px] uppercase tracking-wider text-slate-400">No image</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-slate-600">{url ? url.split("/").pop() : "Choose an image from the library"}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={onPick} className="admin-btn-quiet px-2.5 py-1 text-xs">
              {url ? "Replace" : "Choose image"}
            </button>
            {url ? (
              <button
                type="button"
                onClick={onClear}
                className="rounded px-2 py-1 text-xs font-medium text-red-500 hover:bg-red-50"
              >
                Remove
              </button>
            ) : null}
          </div>
          {showAlt ? (
            <input
              value={alt || ""}
              onChange={(event) => onAlt(event.target.value)}
              placeholder="Alt text: describe the image for screen readers"
              className="admin-input mt-2 text-xs"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ItemsRepeater({
  items,
  label,
  onAdd,
  onRemove,
  render,
}: {
  items: any[];
  label: string;
  onAdd: () => void;
  onRemove: (index: number) => void;
  render: (item: any, index: number) => React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="admin-label mb-0">{label}</span>
        <button type="button" onClick={onAdd} className="admin-btn-quiet px-2.5 py-1 text-xs">
          + Add
        </button>
      </div>
      <div className="mt-2 space-y-2">
        {items.map((item, index) => (
          <div key={index} className="rounded-md border border-slate-200 bg-white p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Item {index + 1}
              </span>
              <button
                type="button"
                onClick={() => onRemove(index)}
                className="text-xs text-red-500 hover:underline"
              >
                Remove
              </button>
            </div>
            <div className="space-y-2">{render(item, index)}</div>
          </div>
        ))}
        {items.length === 0 ? (
          <p className="rounded-md border border-dashed border-slate-300 px-3 py-4 text-center text-xs text-slate-400">
            No items yet. Use “Add” to create one.
          </p>
        ) : null}
      </div>
    </div>
  );
}

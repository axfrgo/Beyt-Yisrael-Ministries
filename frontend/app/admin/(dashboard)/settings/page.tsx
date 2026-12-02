"use client";

import { useEffect, useState } from "react";
import MediaPicker from "@/components/admin/MediaPicker";
import { Field, Input, Notice, PageHeader, Spinner, Textarea, Toggle } from "@/components/admin/ui";
import { adminFetch } from "@/lib/adminApi";
import { assetUrl } from "@/lib/config";
import type { Settings } from "@/lib/types";

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [picker, setPicker] = useState<"logo" | "hero" | null>(null);

  useEffect(() => {
    adminFetch<Settings>("/settings")
      .then(setSettings)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load settings."));
  }, []);

  const update = (key: keyof Settings, patch: Record<string, any>) => {
    setSettings((current) =>
      current ? { ...current, [key]: { ...(current[key] as any), ...patch } } : current,
    );
    setSaved(null);
  };

  const save = async () => {
    if (!settings) return;
    setSaving(true);
    setError(null);
    try {
      const data = await adminFetch<Settings>("/settings", {
        method: "PUT",
        body: JSON.stringify(settings),
      });
      setSettings(data);
      setSaved(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return (
      <div className="py-16">
        {error ? <Notice tone="error">{error}</Notice> : <Spinner label="Loading site settings…" />}
      </div>
    );
  }

  const { brand, theme, hero, contact, social, bible, welcome, announcement, footer } = settings;

  return (
    <>
      <PageHeader
        title="Site settings"
        description="Branding, colours, the home hero, contact details and the footer, all editable without touching code."
        actions={
          <button type="button" onClick={save} disabled={saving} className="admin-btn-primary">
            {saving ? "Saving…" : "Save all settings"}
          </button>
        }
      />

      {error ? (
        <div className="mb-5">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}
      {saved ? (
        <div className="mb-5">
          <Notice tone="success">Settings saved at {saved}. Reload the public site to see them.</Notice>
        </div>
      ) : null}

      <div className="space-y-6">
        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Brand</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Ministry name">
              <Input value={brand.name} onChange={(event) => update("brand", { name: event.target.value })} />
            </Field>
            <Field label="Short name">
              <Input value={brand.short_name} onChange={(event) => update("brand", { short_name: event.target.value })} />
            </Field>
            <Field label="Tagline" className="sm:col-span-2">
              <Input value={brand.tagline} onChange={(event) => update("brand", { tagline: event.target.value })} />
            </Field>
            <div className="sm:col-span-2">
              <span className="admin-label">Logo / emblem</span>
              <div className="flex flex-wrap items-center gap-4">
                <div className="h-16 w-16 overflow-hidden rounded-full border border-slate-200 bg-slate-900">
                  {brand.logo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={assetUrl(brand.logo_url)} alt="" className="h-full w-full object-cover" />
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setPicker("logo")} className="admin-btn-quiet">
                    Choose logo
                  </button>
                  {brand.logo_url ? (
                    <button
                      type="button"
                      onClick={() => update("brand", { logo_url: "" })}
                      className="flex min-h-10 items-center px-1 text-xs text-red-500 hover:underline"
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
          <h2 className="font-display text-xl font-semibold text-slate-900">Theme colours</h2>
          <p className="mt-1 text-sm text-slate-500">These colours drive the whole public site.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <ColorField label="Primary (navy)" value={theme.primary} onChange={(value) => update("theme", { primary: value })} />
            <ColorField label="Primary dark" value={theme.primary_dark} onChange={(value) => update("theme", { primary_dark: value })} />
            <ColorField label="Accent (gold)" value={theme.accent} onChange={(value) => update("theme", { accent: value })} />
            <ColorField label="Accent soft" value={theme.accent_soft} onChange={(value) => update("theme", { accent_soft: value })} />
            <ColorField label="Page background" value={theme.paper} onChange={(value) => update("theme", { paper: value })} />
            <ColorField label="Body text" value={theme.ink} onChange={(value) => update("theme", { ink: value })} />
          </div>
          <div
            className="mt-4 flex items-center justify-between border px-5 py-4"
            style={{ background: theme.paper, color: theme.ink, borderColor: `${theme.accent}55` }}
          >
            <span className="font-display text-lg" style={{ color: theme.primary }}>
              Theme preview
            </span>
            <span className="px-3 py-1.5 text-[11px] uppercase tracking-wider" style={{ background: theme.accent, color: theme.primary_dark }}>
              Accent
            </span>
          </div>
        </section>

        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Home page hero</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Kicker">
              <Input value={hero.kicker} onChange={(event) => update("hero", { kicker: event.target.value })} />
            </Field>
            <Field label="Title">
              <Input value={hero.title} onChange={(event) => update("hero", { title: event.target.value })} />
            </Field>
            <Field label="Subtitle" className="sm:col-span-2">
              <Textarea rows={3} value={hero.subtitle} onChange={(event) => update("hero", { subtitle: event.target.value })} />
            </Field>
            <Field label="Primary button label">
              <Input value={hero.primary_label} onChange={(event) => update("hero", { primary_label: event.target.value })} />
            </Field>
            <Field label="Primary button link">
              <Input value={hero.primary_href} onChange={(event) => update("hero", { primary_href: event.target.value })} />
            </Field>
            <Field label="Secondary button label">
              <Input value={hero.secondary_label} onChange={(event) => update("hero", { secondary_label: event.target.value })} />
            </Field>
            <Field label="Secondary button link">
              <Input value={hero.secondary_href} onChange={(event) => update("hero", { secondary_href: event.target.value })} />
            </Field>
            <div className="sm:col-span-2">
              <span className="admin-label">Hero background image</span>
              <div className="flex flex-wrap items-center gap-4">
                <div className="h-20 w-32 overflow-hidden rounded border border-slate-200 bg-slate-100">
                  {hero.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={assetUrl(hero.image)} alt="" className="h-full w-full object-cover" />
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setPicker("hero")} className="admin-btn-quiet">
                    Choose image
                  </button>
                  {hero.image ? (
                    <button type="button" onClick={() => update("hero", { image: "" })} className="flex min-h-10 items-center px-1 text-xs text-red-500 hover:underline">
                      Remove
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Contact &amp; gatherings</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Email">
              <Input value={contact.email} onChange={(event) => update("contact", { email: event.target.value })} />
            </Field>
            <Field label="Phone">
              <Input value={contact.phone} onChange={(event) => update("contact", { phone: event.target.value })} />
            </Field>
            <Field label="Address / meeting note" className="sm:col-span-2">
              <Input value={contact.address} onChange={(event) => update("contact", { address: event.target.value })} />
            </Field>
            <Field label="Service times" hint="One per line." className="sm:col-span-2">
              <Textarea
                rows={4}
                value={contact.service_times.join("\n")}
                onChange={(event) =>
                  update("contact", {
                    service_times: event.target.value.split("\n").filter((line) => line.trim() !== ""),
                  })
                }
              />
            </Field>
          </div>
        </section>

        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Social links</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Field label="YouTube">
              <Input value={social.youtube} onChange={(event) => update("social", { youtube: event.target.value })} />
            </Field>
            <Field label="Facebook">
              <Input value={social.facebook} onChange={(event) => update("social", { facebook: event.target.value })} />
            </Field>
            <Field label="Instagram">
              <Input value={social.instagram} onChange={(event) => update("social", { instagram: event.target.value })} />
            </Field>
          </div>
        </section>

        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Scripture translation</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Field label="Translation name">
              <Input value={bible.translation_name} onChange={(event) => update("bible", { translation_name: event.target.value })} />
            </Field>
            <Field label="Short code">
              <Input value={bible.translation_short} onChange={(event) => update("bible", { translation_short: event.target.value })} />
            </Field>
            <Field label="Public note" className="sm:col-span-3">
              <Input value={bible.note} onChange={(event) => update("bible", { note: event.target.value })} />
            </Field>
          </div>
        </section>

        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Announcement bar</h2>
          <div className="mt-4 space-y-4">
            <Toggle
              label="Show the announcement bar"
              hint="A thin strip above the site header, useful for feast days and events."
              checked={announcement.enabled}
              onChange={(value) => update("announcement", { enabled: value })}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Message">
                <Input value={announcement.text} onChange={(event) => update("announcement", { text: event.target.value })} />
              </Field>
              <Field label="Link (optional)">
                <Input value={announcement.href} onChange={(event) => update("announcement", { href: event.target.value })} />
              </Field>
            </div>
          </div>
        </section>

        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">New and returning visitors</h2>
          <p className="mt-1 text-sm text-slate-500">
            A device that has never visited sees the first message as a welcome popup over the site.
            Once it is dismissed, the returning message appears at the top of the community page. Both
            are yours to change.
          </p>
          <div className="mt-4 space-y-4">
            <Toggle
              label="Show the welcome popup and community message"
              checked={welcome.enabled}
              onChange={(value) => update("welcome", { enabled: value })}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First visit">
                <Textarea
                  rows={3}
                  value={welcome.new_text}
                  onChange={(event) => update("welcome", { new_text: event.target.value })}
                />
              </Field>
              <Field label="Returning visit">
                <Textarea
                  rows={3}
                  value={welcome.returning_text}
                  onChange={(event) => update("welcome", { returning_text: event.target.value })}
                />
              </Field>
            </div>
          </div>
        </section>

        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Footer</h2>
          <div className="mt-4 space-y-4">
            <Field label="Footer blurb">
              <Textarea rows={2} value={footer.blurb} onChange={(event) => update("footer", { blurb: event.target.value })} />
            </Field>
            <Field label="Copyright line">
              <Input value={footer.copyright} onChange={(event) => update("footer", { copyright: event.target.value })} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Footer scripture">
                <Textarea
                  rows={3}
                  value={brand.footer_scripture?.text || ""}
                  onChange={(event) =>
                    update("brand", {
                      footer_scripture: { ...brand.footer_scripture, text: event.target.value },
                    })
                  }
                />
              </Field>
              <Field label="Scripture reference">
                <Input
                  value={brand.footer_scripture?.reference || ""}
                  onChange={(event) =>
                    update("brand", {
                      footer_scripture: { ...brand.footer_scripture, reference: event.target.value },
                    })
                  }
                />
              </Field>
            </div>
          </div>
        </section>

        <div className="flex justify-end pb-6">
          <button type="button" onClick={save} disabled={saving} className="admin-btn-primary">
            {saving ? "Saving…" : "Save all settings"}
          </button>
        </div>
      </div>

      <MediaPicker
        open={picker !== null}
        onClose={() => setPicker(null)}
        onSelect={(url) => {
          if (picker === "logo") update("brand", { logo_url: url });
          if (picker === "hero") update("hero", { image: url });
        }}
        title={picker === "logo" ? "Choose the ministry emblem" : "Choose the hero background"}
      />
    </>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <span className="admin-label">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 w-12 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
          aria-label={label}
        />
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="admin-input font-mono text-xs"
        />
      </div>
    </div>
  );
}

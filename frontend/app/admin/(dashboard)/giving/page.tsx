"use client";

import { useEffect, useState } from "react";
import { Field, Input, Notice, PageHeader, Spinner, Textarea, Toggle } from "@/components/admin/ui";
import { adminFetch } from "@/lib/adminApi";
import { KIND_LABELS, dayLabel, money } from "@/lib/giving";

type AdminPledge = {
  id: number;
  campaign_id: number;
  campaign_title: string;
  campaign_slug: string;
  name: string;
  email: string;
  amount_cents: number;
  note: string;
  status: string;
  created_at: string;
};

type AdminCampaign = {
  id: number;
  slug: string;
  title: string;
  kind: string;
  summary: string;
  body: string;
  goal_cents: number;
  raised_cents: number;
  supporters: number;
  closes_on: string;
  published: number;
  pledges: AdminPledge[];
};

type AdminIdea = {
  id: number;
  name: string;
  username: string;
  email: string;
  title: string;
  body: string;
  status: string;
  created_at: string;
};

type Draft = {
  title: string;
  kind: string;
  summary: string;
  body: string;
  goal: string;
  closes_on: string;
  published: boolean;
};

const EMPTY: Draft = {
  title: "",
  kind: "project",
  summary: "",
  body: "",
  goal: "",
  closes_on: "",
  published: true,
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Card checkout pending",
  pledged: "Pledged",
  received: "Received",
  cancelled: "Cancelled",
  new: "New",
  planned: "Planned",
  done: "Done",
  hidden: "Hidden",
};

export default function AdminGivingPage() {
  const [campaigns, setCampaigns] = useState<AdminCampaign[] | null>(null);
  const [pledges, setPledges] = useState<AdminPledge[]>([]);
  const [ideas, setIdeas] = useState<AdminIdea[]>([]);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [funds, gifts, submissions] = await Promise.all([
        adminFetch<AdminCampaign[]>("/campaigns"),
        adminFetch<AdminPledge[]>("/pledges"),
        adminFetch<AdminIdea[]>("/ideas"),
      ]);
      setCampaigns(funds);
      setPledges(gifts);
      setIdeas(submissions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the giving records.");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const patchCampaign = (id: number, patch: Partial<AdminCampaign>) => {
    setCampaigns((current) =>
      current ? current.map((campaign) => (campaign.id === id ? { ...campaign, ...patch } : campaign)) : current,
    );
    setSaved(null);
  };

  const createCampaign = async () => {
    if (!draft.title.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await adminFetch<AdminCampaign>("/campaigns", {
        method: "POST",
        body: JSON.stringify({
          title: draft.title,
          kind: draft.kind,
          summary: draft.summary,
          body: draft.body,
          goal: Number(draft.goal) || 0,
          closes_on: draft.closes_on,
          published: draft.published,
        }),
      });
      setDraft(EMPTY);
      setSaved("Fund created.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the fund.");
    } finally {
      setBusy(false);
    }
  };

  const saveCampaign = async (campaign: AdminCampaign) => {
    setBusy(true);
    setError(null);
    try {
      const updated = await adminFetch<AdminCampaign>(`/campaigns/${campaign.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: campaign.title,
          kind: campaign.kind,
          summary: campaign.summary,
          body: campaign.body,
          goal: campaign.goal_cents / 100,
          closes_on: campaign.closes_on,
          published: Boolean(campaign.published),
        }),
      });
      setCampaigns((current) =>
        current ? current.map((item) => (item.id === updated.id ? updated : item)) : current,
      );
      setSaved(`Saved ${updated.title}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the fund.");
    } finally {
      setBusy(false);
    }
  };

  const removeCampaign = async (campaign: AdminCampaign) => {
    if (!window.confirm(`Delete ${campaign.title} and its pledges?`)) return;
    setBusy(true);
    try {
      await adminFetch(`/campaigns/${campaign.id}`, { method: "DELETE" });
      setSaved(`${campaign.title} deleted.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the fund.");
    } finally {
      setBusy(false);
    }
  };

  const setPledgeStatus = async (pledge: AdminPledge, status: string) => {
    setBusy(true);
    try {
      await adminFetch(`/pledges/${pledge.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await load();
      setSaved(`${pledge.name}'s gift marked ${status}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the pledge.");
    } finally {
      setBusy(false);
    }
  };

  const setIdeaStatus = async (idea: AdminIdea, status: string) => {
    setBusy(true);
    try {
      await adminFetch(`/ideas/${idea.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await load();
      setSaved(`"${idea.title}" marked ${status}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the idea.");
    } finally {
      setBusy(false);
    }
  };

  const removeIdea = async (idea: AdminIdea) => {
    if (!window.confirm(`Delete "${idea.title}"?`)) return;
    setBusy(true);
    try {
      await adminFetch(`/ideas/${idea.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the idea.");
    } finally {
      setBusy(false);
    }
  };

  if (!campaigns) {
    return (
      <div className="py-16">
        {error ? <Notice tone="error">{error}</Notice> : <Spinner label="Loading the giving records…" />}
      </div>
    );
  }

  const totalRaised = campaigns.reduce((sum, campaign) => sum + campaign.raised_cents, 0);

  return (
    <>
      <PageHeader
        title="Giving and ideas"
        description="The funds of the house, the pledges recorded on the site, and the ideas the community has brought."
      />

      <div className="space-y-6 pb-10">
        {error ? <Notice tone="error">{error}</Notice> : null}
        {saved ? <Notice tone="success">{saved}</Notice> : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="admin-card p-5">
            <p className="admin-label">Open funds</p>
            <p className="mt-1 font-display text-2xl font-semibold text-slate-900">{campaigns.length}</p>
          </div>
          <div className="admin-card p-5">
            <p className="admin-label">Pledged in total</p>
            <p className="mt-1 font-display text-2xl font-semibold text-slate-900">{money(totalRaised)}</p>
          </div>
          <div className="admin-card p-5">
            <p className="admin-label">Ideas waiting</p>
            <p className="mt-1 font-display text-2xl font-semibold text-slate-900">
              {ideas.filter((idea) => idea.status === "new").length}
            </p>
          </div>
        </div>

        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Open a new fund</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Title">
              <Input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
            </Field>
            <Field label="Kind">
              <select
                value={draft.kind}
                onChange={(event) => setDraft({ ...draft, kind: event.target.value })}
                className="admin-input"
              >
                <option value="project">Community project</option>
                <option value="fundraiser">Fundraiser</option>
                <option value="offering">Offering</option>
              </select>
            </Field>
            <Field label="Goal in dollars, 0 for an open offering">
              <Input
                inputMode="decimal"
                value={draft.goal}
                onChange={(event) => setDraft({ ...draft, goal: event.target.value })}
              />
            </Field>
            <Field label="Closes on, optional">
              <Input
                type="date"
                value={draft.closes_on}
                onChange={(event) => setDraft({ ...draft, closes_on: event.target.value })}
              />
            </Field>
            <Field label="Summary" className="sm:col-span-2">
              <Input
                value={draft.summary}
                onChange={(event) => setDraft({ ...draft, summary: event.target.value })}
              />
            </Field>
            <Field label="Description" className="sm:col-span-2">
              <Textarea
                rows={3}
                value={draft.body}
                onChange={(event) => setDraft({ ...draft, body: event.target.value })}
              />
            </Field>
            <div className="sm:col-span-2">
              <Toggle
                label="Published"
                checked={draft.published}
                onChange={(value) => setDraft({ ...draft, published: value })}
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <button type="button" onClick={createCampaign} disabled={busy || !draft.title.trim()} className="admin-btn-primary">
              Create fund
            </button>
          </div>
        </section>

        {campaigns.map((campaign) => (
          <section key={campaign.id} className="admin-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="admin-label">{KIND_LABELS[campaign.kind] || campaign.kind}</p>
                <h2 className="mt-1 font-display text-xl font-semibold text-slate-900">{campaign.title}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {money(campaign.raised_cents)} pledged by {campaign.supporters}{" "}
                  {campaign.supporters === 1 ? "gift" : "gifts"} · /{campaign.slug}
                  {campaign.published ? "" : " · unpublished"}
                </p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => saveCampaign(campaign)} disabled={busy} className="admin-btn-primary">
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => removeCampaign(campaign)}
                  disabled={busy}
                  className="admin-btn-quiet text-red-600"
                >
                  Delete
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Title">
                <Input
                  value={campaign.title}
                  onChange={(event) => patchCampaign(campaign.id, { title: event.target.value })}
                />
              </Field>
              <Field label="Kind">
                <select
                  value={campaign.kind}
                  onChange={(event) => patchCampaign(campaign.id, { kind: event.target.value })}
                  className="admin-input"
                >
                  <option value="project">Community project</option>
                  <option value="fundraiser">Fundraiser</option>
                  <option value="offering">Offering</option>
                </select>
              </Field>
              <Field label="Goal in dollars, 0 for an open offering">
                <Input
                  inputMode="decimal"
                  value={String(campaign.goal_cents / 100)}
                  onChange={(event) =>
                    patchCampaign(campaign.id, {
                      goal_cents: Math.round((Number(event.target.value) || 0) * 100),
                    })
                  }
                />
              </Field>
              <Field label="Closes on, optional">
                <Input
                  type="date"
                  value={campaign.closes_on}
                  onChange={(event) => patchCampaign(campaign.id, { closes_on: event.target.value })}
                />
              </Field>
              <Field label="Summary" className="sm:col-span-2">
                <Input
                  value={campaign.summary}
                  onChange={(event) => patchCampaign(campaign.id, { summary: event.target.value })}
                />
              </Field>
              <Field label="Description" className="sm:col-span-2">
                <Textarea
                  rows={3}
                  value={campaign.body}
                  onChange={(event) => patchCampaign(campaign.id, { body: event.target.value })}
                />
              </Field>
              <div className="sm:col-span-2">
                <Toggle
                  label="Published"
                  checked={Boolean(campaign.published)}
                  onChange={(value) => patchCampaign(campaign.id, { published: value ? 1 : 0 })}
                />
              </div>
            </div>
          </section>
        ))}

        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Pledges</h2>
          <p className="mt-1 text-sm text-slate-500">
            Mark a gift received once the money has arrived. Cancelled gifts are left out of the totals.
          </p>
          {pledges.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No pledges yet.</p>
          ) : (
            <>
            <div className="mt-4 space-y-2 md:hidden">
              {pledges.map((pledge) => (
                <div key={pledge.id} className="rounded-md border border-slate-200 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">{pledge.name}</p>
                      <p className="break-words text-xs text-slate-400">
                        {pledge.campaign_title}
                        {pledge.email ? ` · ${pledge.email}` : ""}
                      </p>
                    </div>
                    <p className="shrink-0 font-semibold text-slate-900">{money(pledge.amount_cents)}</p>
                  </div>
                  {pledge.note ? <p className="mt-2 text-xs text-slate-500">{pledge.note}</p> : null}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                      {STATUS_LABELS[pledge.status] || pledge.status}
                    </span>
                    <div className="flex gap-3">
                      {pledge.status !== "received" ? (
                        <button
                          type="button"
                          onClick={() => setPledgeStatus(pledge, "received")}
                          disabled={busy}
                          className="text-xs font-semibold text-emerald-600 hover:underline"
                        >
                          Received
                        </button>
                      ) : null}
                      {pledge.status !== "cancelled" ? (
                        <button
                          type="button"
                          onClick={() => setPledgeStatus(pledge, "cancelled")}
                          disabled={busy}
                          className="text-xs text-slate-400 hover:underline"
                        >
                          Cancel
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
                  <tr>
                    <th className="py-2">Given by</th>
                    <th className="py-2">Fund</th>
                    <th className="py-2">Amount</th>
                    <th className="py-2">Note</th>
                    <th className="py-2">Status</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {pledges.map((pledge) => (
                    <tr key={pledge.id} className="border-t border-slate-100">
                      <td className="py-3">
                        <p className="font-medium text-slate-900">{pledge.name}</p>
                        <p className="text-xs text-slate-400">{pledge.email || dayLabel(pledge.created_at.slice(0, 10))}</p>
                      </td>
                      <td className="py-3 text-slate-600">{pledge.campaign_title}</td>
                      <td className="py-3 font-semibold text-slate-900">{money(pledge.amount_cents)}</td>
                      <td className="py-3 text-slate-500">{pledge.note || ""}</td>
                      <td className="py-3">
                        <span className="text-xs uppercase tracking-[0.12em] text-slate-500">
                          {STATUS_LABELS[pledge.status] || pledge.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-2">
                          {pledge.status !== "received" ? (
                            <button
                              type="button"
                              onClick={() => setPledgeStatus(pledge, "received")}
                              disabled={busy}
                              className="text-xs font-semibold text-emerald-600 hover:underline"
                            >
                              Received
                            </button>
                          ) : null}
                          {pledge.status !== "cancelled" ? (
                            <button
                              type="button"
                              onClick={() => setPledgeStatus(pledge, "cancelled")}
                              disabled={busy}
                              className="text-xs text-slate-400 hover:underline"
                            >
                              Cancel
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
        </section>

        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Ideas for growth</h2>
          {ideas.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No ideas have been brought yet.</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {ideas.map((idea) => (
                <li key={idea.id} className="border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-slate-900">{idea.title}</p>
                      <p className="text-xs text-slate-400">
                        {idea.username ? `@${idea.username}` : idea.name || "A member"}
                        {idea.email ? ` · ${idea.email}` : ""} · {dayLabel(idea.created_at.slice(0, 10))}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={idea.status}
                        onChange={(event) => setIdeaStatus(idea, event.target.value)}
                        className="admin-input py-1.5 text-xs"
                      >
                        <option value="new">New</option>
                        <option value="planned">Planned</option>
                        <option value="done">Done</option>
                        <option value="hidden">Hidden</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => removeIdea(idea)}
                        disabled={busy}
                        className="flex min-h-10 items-center px-1 text-xs text-red-500 hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{idea.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

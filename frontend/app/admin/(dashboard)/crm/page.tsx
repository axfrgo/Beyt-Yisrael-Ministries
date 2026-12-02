"use client";

import { useEffect, useState } from "react";
import { Notice, PageHeader, Spinner } from "@/components/admin/ui";
import { adminFetch } from "@/lib/adminApi";

type Totals = {
  members: number;
  new_members: number;
  page_views: number;
  clicks: number;
  audio_plays: number;
  posts: number;
  audio_pieces: number;
  audio_pending: number;
  creators: number;
  creators_pending: number;
  sign_ins: number;
  sign_ups: number;
  transcriptions: number;
  visitors: number;
  active_now: number;
};

type SeriesPoint = { day: string; views: number; events: number };
type PageRow = { path: string; views: number };
type ClickRow = { label: string; path: string; clicks: number };
type PathStat = { path: string; views: number; clicks: number };
type DeviceRow = { device: string; views: number };

type EventRow = {
  id: number;
  kind: string;
  path: string;
  label: string;
  detail: string;
  created_at: string;
  name: string | null;
  username: string | null;
};

type Person = {
  id: number;
  name: string;
  username: string;
  email: string;
  created_at: string;
  last_seen: string | null;
  events: number;
  last_kind: string | null;
  posts: number;
  audio: number;
  creator_approved: number | null;
};

type Overview = {
  days: number;
  totals: Totals;
  series: SeriesPoint[];
  top_pages: PageRow[];
  top_clicks: ClickRow[];
  path_stats: PathStat[];
  devices: DeviceRow[];
  recent: EventRow[];
  people: Person[];
};

type MemberDetail = {
  member: { id: number; name: string; username: string; email: string; bio: string; created_at: string };
  creator: { display_name: string; bio: string; approved: number } | null;
  events: EventRow[];
  posts: { id: number; body: string; image: string; created_at: string }[];
  audio: { id: number; title: string; kind: string; status: string; plays: number; created_at: string }[];
};

const DAY_OPTIONS = [1, 7, 30, 90];

const KINDS = [
  { value: "", label: "Every event" },
  { value: "page_view", label: "Page views" },
  { value: "click", label: "Clicks" },
  { value: "audio_play", label: "Audio listens" },
  { value: "sign_in", label: "Sign ins" },
  { value: "sign_up", label: "New accounts" },
  { value: "audio_upload", label: "Audio uploads" },
  { value: "audio_publish", label: "Audio releases" },
  { value: "transcribe", label: "Transcriptions" },
  { value: "creator_profile", label: "Creator profiles" },
  { value: "post", label: "Community posts" },
  { value: "follow", label: "Follows" },
];

function when(value: string | null | undefined): string {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function dayLabel(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function ago(value: string | null | undefined): string {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return when(value);
}

function eventDetail(detail: string): string[] {
  if (!detail) return [];
  try {
    const data = JSON.parse(detail) as Record<string, unknown>;
    const bits: string[] = [];
    if (typeof data.device === "string") bits.push(data.device);
    if (typeof data.viewport === "string") bits.push(data.viewport);
    if (typeof data.referrer === "string" && data.referrer) bits.push(`from ${data.referrer}`);
    if (typeof data.href === "string" && data.href) bits.push(data.href);
    return bits;
  } catch {
    return [detail];
  }
}

function kindStyle(kind: string): string {
  if (kind === "page_view") return "bg-sky-50 text-sky-700 border-sky-200";
  if (kind === "click") return "bg-violet-50 text-violet-700 border-violet-200";
  if (kind === "audio_play") return "bg-amber-50 text-amber-700 border-amber-200";
  if (kind === "sign_up") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (kind === "sign_in") return "bg-teal-50 text-teal-700 border-teal-200";
  if (kind.startsWith("audio")) return "bg-rose-50 text-rose-700 border-rose-200";
  return "bg-slate-100 text-slate-600 border-slate-200";
}

function EventTable({ rows }: { rows: EventRow[] }) {
  if (!rows.length) {
    return <p className="mt-3 text-sm text-slate-500">No events in this window.</p>;
  }
  return (
    <>
      <div className="mt-4 space-y-2 md:hidden">
        {rows.map((row) => (
          <div key={row.id} className="rounded-md border border-slate-200 bg-white p-3">
            <div className="flex items-start justify-between gap-3">
              <span
                className={`inline-block border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] ${kindStyle(row.kind)}`}
              >
                {row.kind.replace(/_/g, " ")}
              </span>
              <span className="shrink-0 text-[11px] text-slate-400">{ago(row.created_at)}</span>
            </div>
            <p className="mt-2 text-sm text-slate-700">
              {row.username ? `${row.name} @${row.username}` : "Guest"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {row.path || "/"}
              {row.label ? <span className="block text-slate-400">{row.label}</span> : null}
            </p>
            {eventDetail(row.detail).length ? (
              <div className="mt-2 flex flex-wrap gap-1">
                {eventDetail(row.detail).map((bit) => (
                  <span key={bit} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                    {bit}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
      <div className="mt-4 hidden overflow-x-auto md:block">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
          <tr>
            <th className="py-2">Event</th>
            <th className="py-2">Who</th>
            <th className="py-2">Where</th>
            <th className="py-2">Detail</th>
            <th className="py-2">When</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-slate-100">
              <td className="py-2.5">
                <span
                  className={`inline-block border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] ${kindStyle(row.kind)}`}
                >
                  {row.kind.replace(/_/g, " ")}
                </span>
              </td>
              <td className="py-2.5 text-slate-600">
                {row.username ? (
                  <>
                    {row.name}
                    <span className="block text-xs text-slate-400">@{row.username}</span>
                  </>
                ) : (
                  <span className="text-slate-400">Guest</span>
                )}
              </td>
              <td className="py-2.5 text-slate-600">
                <span className="block">{row.path || "/"}</span>
                {row.label ? <span className="text-xs text-slate-400">{row.label}</span> : null}
              </td>
              <td className="max-w-[300px] py-2.5 text-xs text-slate-500">
                <div className="flex flex-wrap gap-1">
                  {eventDetail(row.detail).length ? (
                    eventDetail(row.detail).map((bit) => (
                      <span key={bit} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                        {bit}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-300">No extra detail</span>
                  )}
                </div>
              </td>
              <td className="whitespace-nowrap py-2.5 text-xs text-slate-400" title={when(row.created_at)}>
                {ago(row.created_at)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </>
  );
}

export default function AdminCrmPage() {
  const [days, setDays] = useState(7);
  const [data, setData] = useState<Overview | null>(null);
  const [tab, setTab] = useState<"overview" | "activity" | "people">("overview");
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [eventTotal, setEventTotal] = useState(0);
  const [kind, setKind] = useState("");
  const [eventsLoading, setEventsLoading] = useState(false);
  const [selected, setSelected] = useState<Person | null>(null);
  const [detail, setDetail] = useState<MemberDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    setData(null);
    setError(null);
    adminFetch<Overview>(`/crm/overview?days=${days}`)
      .then((result) => {
        if (alive) setData(result);
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : "Could not load the CRM.");
      });
    return () => {
      alive = false;
    };
  }, [days]);

  useEffect(() => {
    if (tab !== "activity") return;
    let alive = true;
    setEventsLoading(true);
    adminFetch<{ total: number; events: EventRow[] }>(
      `/crm/events?days=${days}&limit=200${kind ? `&kind=${kind}` : ""}`,
    )
      .then((result) => {
        if (!alive) return;
        setEvents(result.events);
        setEventTotal(result.total);
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : "Could not load the activity log.");
      })
      .finally(() => {
        if (alive) setEventsLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [tab, kind, days]);

  const openPerson = async (person: Person) => {
    setSelected(person);
    setDetail(null);
    setDetailLoading(true);
    try {
      setDetail(await adminFetch<MemberDetail>(`/crm/members/${person.id}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load that member.");
    } finally {
      setDetailLoading(false);
    }
  };

  if (!data) {
    return (
      <div className="py-16">
        {error ? <Notice tone="error">{error}</Notice> : <Spinner label="Opening the community CRM…" />}
      </div>
    );
  }

  const { totals } = data;
  const maxViews = Math.max(1, ...data.series.map((point) => point.views));
  const maxPage = Math.max(1, ...data.top_pages.map((page) => page.views));
  const maxClick = Math.max(1, ...data.top_clicks.map((click) => click.clicks));

  const cards = [
    { label: "Members", value: totals.members, note: `${totals.new_members} new in ${days} days` },
    { label: "Visitors", value: totals.visitors, note: "Unique browser sessions" },
    { label: "Page views", value: totals.page_views, note: `${days} day window` },
    { label: "Clicks", value: totals.clicks, note: "Links and buttons" },
    { label: "Audio listens", value: totals.audio_plays, note: "All published pieces" },
    { label: "Active now", value: totals.active_now, note: "Seen in the last 15 min" },
    { label: "Creators", value: totals.creators, note: `${totals.creators_pending} waiting` },
    { label: "Audio pieces", value: totals.audio_pieces, note: `${totals.audio_pending} in review` },
  ];
  const maxPathViews = Math.max(1, ...(data.path_stats || []).map((row) => row.views));
  const totalDeviceViews = Math.max(1, (data.devices || []).reduce((sum, row) => sum + row.views, 0));

  return (
    <>
      <PageHeader
        title="Community CRM"
        description="Every page view, click, listen, sign in and creator action in one place, with the people behind them."
        actions={
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {totals.active_now} active now
          </span>
        }
      />

      <div className="space-y-6 pb-10">
        {error ? <Notice tone="error">{error}</Notice> : null}

        <div className="flex flex-wrap items-center gap-2">
          {DAY_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setDays(option)}
              className={
                days === option
                  ? "admin-btn-primary px-3 py-1.5 text-xs"
                  : "admin-btn-quiet px-3 py-1.5 text-xs"
              }
            >
              {option === 1 ? "Today" : `${option} days`}
            </button>
          ))}
          <div className="ml-auto flex gap-2">
            {(["overview", "activity", "people"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setTab(value)}
                className={
                  tab === value
                    ? "bg-midnight px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white"
                    : "border border-slate-200 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 hover:border-slate-400"
                }
              >
                {value}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {cards.map((card) => (
            <div key={card.label} className="admin-card p-4">
              <p className="admin-label leading-tight">{card.label}</p>
              <p className="mt-1 font-display text-xl font-semibold text-slate-900 sm:text-2xl">{card.value}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">{card.note}</p>
            </div>
          ))}
        </div>

        {tab === "overview" ? (
          <>
            <section className="admin-card p-5">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-semibold text-slate-900">Page views</h2>
                  <p className="text-xs text-slate-400">Daily views with all events behind them.</p>
                </div>
                <p className="text-xs text-slate-400">{totals.page_views} views in this window</p>
              </div>
              <div className="mt-5 flex h-40 items-end gap-1 border-b border-slate-100 pb-1">
                {data.series.map((point) => (
                  <div
                    key={point.day}
                    className="group flex h-full flex-1 items-end"
                    title={`${dayLabel(point.day)}: ${point.views} views, ${point.events} events`}
                  >
                    <div
                      className="w-full bg-midnight/80 transition group-hover:bg-gold"
                      style={{ height: `${Math.max(2, (point.views / maxViews) * 100)}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-1 flex justify-between text-[10px] uppercase tracking-[0.12em] text-slate-400">
                <span>{dayLabel(data.series[0]?.day || "")}</span>
                <span>{dayLabel(data.series[data.series.length - 1]?.day || "")}</span>
              </div>
            </section>

            <section className="admin-card p-5">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-semibold text-slate-900">Where people read</h2>
                  <p className="text-xs text-slate-400">Page views and clicks for each page in this window.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(data.devices || []).map((device) => (
                    <span key={device.device} className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
                      {device.device} · {Math.round((device.views / totalDeviceViews) * 100)}%
                    </span>
                  ))}
                </div>
              </div>
              {data.path_stats.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">No page activity yet.</p>
              ) : (
                <>
                <div className="mt-4 space-y-2 md:hidden">
                  {data.path_stats.map((row) => (
                    <div key={row.path} className="rounded-md border border-slate-200 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 break-all text-sm text-slate-700">{row.path || "/"}</p>
                        <span className="shrink-0 text-[10px] uppercase tracking-[0.12em] text-slate-400">
                          {row.views} views
                        </span>
                      </div>
                      <div className="mt-2 flex gap-4 text-xs text-slate-500">
                        <span>{row.clicks} clicks</span>
                        <span>{row.views ? `${Math.round((row.clicks / row.views) * 100)}%` : "0%"} click rate</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
                      <tr>
                        <th className="py-2">Page</th>
                        <th className="py-2 text-right">Views</th>
                        <th className="py-2 text-right">Clicks</th>
                        <th className="py-2 text-right">Click rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.path_stats.map((row) => (
                        <tr key={row.path} className="border-t border-slate-100">
                          <td className="py-2.5 text-slate-700">
                            <div className="flex items-center gap-2">
                              <span className="truncate">{row.path || "/"}</span>
                              <div className="hidden h-1 w-24 bg-slate-100 sm:block">
                                <div className="h-full bg-gold" style={{ width: `${Math.max(3, (row.views / maxPathViews) * 100)}%` }} />
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 text-right text-slate-600">{row.views}</td>
                          <td className="py-2.5 text-right text-slate-600">{row.clicks}</td>
                          <td className="py-2.5 text-right text-xs text-slate-400">
                            {row.views ? `${Math.round((row.clicks / row.views) * 100)}%` : "0%"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
              )}
            </section>

            <div className="grid gap-5 lg:grid-cols-2">
              <section className="admin-card p-5">
                <h2 className="font-display text-xl font-semibold text-slate-900">Most visited pages</h2>
                {data.top_pages.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">No page views yet.</p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {data.top_pages.map((page) => (
                      <li key={page.path}>
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="truncate text-slate-700">{page.path || "/"}</span>
                          <span className="text-xs text-slate-400">{page.views}</span>
                        </div>
                        <div className="mt-1 h-1.5 bg-slate-100">
                          <div
                            className="h-full bg-gold"
                            style={{ width: `${Math.max(3, (page.views / maxPage) * 100)}%` }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="admin-card p-5">
                <h2 className="font-display text-xl font-semibold text-slate-900">Hot click points</h2>
                <p className="text-xs text-slate-400">The links and buttons people reach for most.</p>
                {data.top_clicks.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">No clicks recorded yet.</p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {data.top_clicks.map((click, index) => (
                      <li key={`${click.label}-${click.path}-${index}`}>
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="truncate text-slate-700">{click.label || click.path}</span>
                          <span className="text-xs text-slate-400">{click.clicks}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <div className="h-1.5 flex-1 bg-slate-100">
                            <div
                              className="h-full bg-midnight/70"
                              style={{ width: `${Math.max(3, (click.clicks / maxClick) * 100)}%` }}
                            />
                          </div>
                          <span className="max-w-[45%] truncate text-[10px] text-slate-400">{click.path}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <section className="admin-card p-5">
              <h2 className="font-display text-xl font-semibold text-slate-900">Live activity</h2>
              <EventTable rows={data.recent} />
            </section>
          </>
        ) : null}

        {tab === "activity" ? (
          <section className="admin-card p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-900">Activity log</h2>
                <p className="text-xs text-slate-400">
                  {eventTotal} events in this window, newest first.
                </p>
              </div>
              <select value={kind} onChange={(event) => setKind(event.target.value)} className="admin-input w-52 text-xs">
                {KINDS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            {eventsLoading ? <p className="mt-4 text-sm text-slate-500">Loading the log…</p> : <EventTable rows={events} />}
          </section>
        ) : null}

        {tab === "people" ? (
          <>
            {selected ? (
              <section className="admin-card p-5">
                <div className="flex items-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-slate-900">
                      {selected.name} <span className="text-sm text-slate-400">@{selected.username}</span>
                    </h2>
                    <p className="text-xs text-slate-400">
                      {selected.email} · joined {when(selected.created_at)} · last seen {when(selected.last_seen)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(null);
                      setDetail(null);
                    }}
                    className="admin-btn-quiet"
                  >
                    Close
                  </button>
                </div>
                {detailLoading ? <p className="mt-4 text-sm text-slate-500">Loading the member log…</p> : null}
                {detail ? (
                  <div className="mt-5 grid gap-5 lg:grid-cols-2">
                    <div>
                      <h3 className="admin-label">Recent activity</h3>
                      <ul className="mt-2 space-y-2 text-sm">
                        {detail.events.slice(0, 14).map((event) => (
                          <li key={event.id} className="border-b border-slate-100 pb-2">
                            <span className="text-slate-700">{event.kind.replace(/_/g, " ")}</span>
                            <span className="text-slate-400"> · {event.path || "/"} · {when(event.created_at)}</span>
                            {event.label ? (
                              <span className="block truncate text-xs text-slate-400">{event.label}</span>
                            ) : null}
                          </li>
                        ))}
                        {detail.events.length === 0 ? <li className="text-slate-400">No events yet.</li> : null}
                      </ul>
                    </div>
                    <div>
                      <h3 className="admin-label">Creator and audio</h3>
                      <p className="mt-2 text-sm text-slate-600">
                        {detail.creator
                          ? `${detail.creator.display_name} · ${detail.creator.approved ? "approved creator" : "waiting for approval"}`
                          : "Not a creator."}
                      </p>
                      <ul className="mt-2 space-y-2 text-sm">
                        {detail.audio.map((item) => (
                          <li key={item.id} className="border-b border-slate-100 pb-2">
                            <span className="text-slate-700">{item.title}</span>
                            <span className="text-slate-400">
                              {" "}
                              · {item.kind} · {item.status} · {item.plays} listens
                            </span>
                          </li>
                        ))}
                        {detail.audio.length === 0 ? <li className="text-slate-400">No audio releases.</li> : null}
                      </ul>
                      <h3 className="admin-label mt-5">Recent posts</h3>
                      <p className="mt-1 text-sm text-slate-600">{detail.posts.length} recent posts</p>
                      <ul className="mt-2 space-y-1 text-xs text-slate-500">
                        {detail.posts.slice(0, 5).map((post) => (
                          <li key={post.id} className="truncate">
                            {post.body || "(photo)"} · {when(post.created_at)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ) : null}
              </section>
            ) : null}

            <section className="admin-card p-5">
              <h2 className="font-display text-xl font-semibold text-slate-900">People</h2>
              <p className="text-xs text-slate-400">Ordered by the last event seen for each member.</p>
              <div className="mt-4 space-y-2 md:hidden">
                {data.people.map((person) => (
                  <div key={person.id} className="rounded-md border border-slate-200 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-1.5 font-medium text-slate-900">
                          {person.name}
                          {person.creator_approved !== null ? (
                            <span className={`border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] ${person.creator_approved ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
                              {person.creator_approved ? "Creator" : "Pending"}
                            </span>
                          ) : null}
                        </p>
                        <p className="truncate text-xs text-slate-400">@{person.username} · {person.email}</p>
                      </div>
                      {person.last_kind ? (
                        <span className={`shrink-0 border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] ${kindStyle(person.last_kind)}`}>
                          {person.last_kind.replace(/_/g, " ")}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span>Last seen {ago(person.last_seen)}</span>
                      <span>{person.events} events</span>
                      <span>{person.posts} posts</span>
                      <span>{person.audio} audio</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openPerson(person)}
                      className="admin-btn-quiet mt-3 w-full px-3 py-2 text-xs"
                    >
                      View log
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-4 hidden overflow-x-auto md:block">
                <table className="w-full min-w-[940px] text-left text-sm">
                  <thead className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
                    <tr>
                      <th className="py-2">Member</th>
                      <th className="py-2">Last seen</th>
                      <th className="py-2">Last event</th>
                      <th className="py-2">Events</th>
                      <th className="py-2">Posts</th>
                      <th className="py-2">Audio</th>
                      <th className="py-2">Joined</th>
                      <th className="py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {data.people.map((person) => (
                      <tr key={person.id} className="border-t border-slate-100">
                        <td className="py-3">
                          <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                            {person.name}
                            {person.creator_approved !== null ? (
                              <span className={`border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] ${person.creator_approved ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
                                {person.creator_approved ? "Creator" : "Creator pending"}
                              </span>
                            ) : null}
                          </p>
                          <p className="text-xs text-slate-400">
                            @{person.username} · {person.email}
                          </p>
                        </td>
                        <td className="py-3 text-xs text-slate-500" title={when(person.last_seen)}>{ago(person.last_seen)}</td>
                        <td className="py-3">
                          {person.last_kind ? (
                            <span className={`inline-block border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] ${kindStyle(person.last_kind)}`}>
                              {person.last_kind.replace(/_/g, " ")}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-300">None</span>
                          )}
                        </td>
                        <td className="py-3 text-slate-600">{person.events}</td>
                        <td className="py-3 text-slate-600">{person.posts}</td>
                        <td className="py-3 text-slate-600">{person.audio}</td>
                        <td className="py-3 text-xs text-slate-500">{when(person.created_at)}</td>
                        <td className="py-3 text-right">
                          <button type="button" onClick={() => openPerson(person)} className="text-xs text-midnight hover:underline">
                            View log
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : null}
      </div>
    </>
  );
}

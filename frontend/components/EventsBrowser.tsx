"use client";

import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/config";
import { safeHref } from "@/lib/safeUrl";
import { getCalendar, getEvents } from "@/lib/api";
import type { CalendarPayload, GatheringEvent } from "@/lib/types";

type View = "month" | "week" | "year";
type Kind = "all" | "in_person" | "digital";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const VIEWS: Array<{ id: View; label: string }> = [
  { id: "year", label: "Year" },
  { id: "month", label: "Month" },
  { id: "week", label: "Week" },
];
const KINDS: Array<{ id: Kind; label: string }> = [
  { id: "all", label: "All" },
  { id: "in_person", label: "In person" },
  { id: "digital", label: "Digital" },
];

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function iso(day: Date): string {
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

function fromISO(value: string): Date {
  return new Date(`${value}T12:00:00`);
}

function startOfWeek(day: Date): Date {
  const copy = new Date(day);
  copy.setDate(copy.getDate() - copy.getDay());
  return copy;
}

function endOfWeek(day: Date): Date {
  const copy = startOfWeek(day);
  copy.setDate(copy.getDate() + 6);
  return copy;
}

export default function EventsBrowser() {
  const [view, setView] = useState<View>("month");
  const [kind, setKind] = useState<Kind>("all");
  const [cursor, setCursor] = useState<Date>(() => new Date());
  const [events, setEvents] = useState<GatheringEvent[]>([]);
  const [calendar, setCalendar] = useState<CalendarPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const range = useMemo(() => {
    if (view === "week") {
      return { start: iso(startOfWeek(cursor)), end: iso(endOfWeek(cursor)) };
    }
    if (view === "year") {
      return { start: `${cursor.getFullYear()}-01-01`, end: `${cursor.getFullYear()}-12-31` };
    }
    return {
      start: iso(new Date(cursor.getFullYear(), cursor.getMonth(), 1)),
      end: iso(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0)),
    };
  }, [view, cursor]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([
      getEvents({ start: range.start, end: range.end, kind }),
      getCalendar(range.start, range.end),
    ])
      .then(([list, payload]) => {
        if (!alive) return;
        setEvents(list);
        setCalendar(payload);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [range.start, range.end, kind]);

  const days = calendar?.days ?? [];

  const eventDates = useMemo(() => {
    const map = new Map<string, GatheringEvent[]>();
    for (const event of events) {
      const list = map.get(event.date) ?? [];
      list.push(event);
      map.set(event.date, list);
    }
    return map;
  }, [events]);

  const yearMonths = useMemo(
    () =>
      Array.from({ length: 12 }, (_, index) => {
        const monthDays = days.filter((day) => Number(day.date.slice(5, 7)) === index + 1);
        const hebrew = Array.from(
          new Set(monthDays.map((day) => `${day.hebrew_month_name} ${day.hebrew_year}`)),
        );
        const feasts = Array.from(
          new Set(monthDays.filter((day) => day.feast).map((day) => day.feast as string)),
        );
        const count = events.filter((event) => Number(event.date.slice(5, 7)) === index + 1).length;
        return {
          index,
          label: new Date(cursor.getFullYear(), index, 1).toLocaleDateString("en", {
            month: "long",
          }),
          hebrew,
          feasts,
          count,
        };
      }),
    [days, events, cursor],
  );

  const shift = (direction: number) => {
    setCursor((current) => {
      const next = new Date(current);
      if (view === "year") {
        next.setFullYear(current.getFullYear() + direction);
      } else if (view === "week") {
        next.setDate(current.getDate() + direction * 7);
      } else {
        next.setDate(1);
        next.setMonth(current.getMonth() + direction);
      }
      return next;
    });
  };

  const heading =
    view === "year"
      ? String(cursor.getFullYear())
      : view === "week"
        ? `${startOfWeek(cursor).toLocaleDateString("en", { month: "long", day: "numeric" })} to ${endOfWeek(cursor).toLocaleDateString("en", { month: "long", day: "numeric", year: "numeric" })}`
        : cursor.toLocaleDateString("en", { month: "long", year: "numeric" });

  const leading = days.length ? fromISO(days[0].date).getDay() : 0;

  return (
    <>
      <section className="relative overflow-hidden bg-midnight pb-16 pt-24 text-parchment">
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            background:
              "radial-gradient(circle at 15% 10%, rgba(181,139,70,0.35), transparent 42%), radial-gradient(circle at 85% 90%, rgba(181,139,70,0.2), transparent 48%)",
          }}
        />
        <div className="container-page relative">
          <p className="eyebrow">Gatherings</p>
          <h1 className="display mt-4 text-4xl leading-tight sm:text-6xl">Meet us in person and online</h1>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-parchment/70">
            Weekly Sabbaths, Torah study, and prayer. Some weeks we gather in the room, some weeks over
            Zoom, and every gathering is listed on the Hebrew calendar below.
          </p>
        </div>
      </section>

      <section className="container-page py-10 sm:py-14">
        <div className="flex flex-col gap-5 border-b border-ink/10 pb-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {VIEWS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setView(option.id)}
                className={cn(
                  "min-h-10 border px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] transition",
                  view === option.id
                    ? "border-midnight bg-midnight text-parchment"
                    : "border-ink/15 text-ink/60 hover:border-gold hover:text-midnight",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="flex w-full flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => shift(-1)}
              className="flex h-10 w-10 shrink-0 items-center justify-center border border-ink/15 text-ink/60 transition hover:border-gold hover:text-midnight"
              aria-label={`Previous ${view}`}
            >
              <span aria-hidden="true">←</span>
            </button>
            <div className="min-w-0 flex-1 text-center sm:min-w-[13rem] sm:flex-none">
              <p className="font-display text-base leading-tight text-midnight sm:text-lg">{heading}</p>
              <p className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-gold">
                {calendar?.hebrew_label || "\u00a0"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => shift(1)}
              className="flex h-10 w-10 shrink-0 items-center justify-center border border-ink/15 text-ink/60 transition hover:border-gold hover:text-midnight"
              aria-label={`Next ${view}`}
            >
              <span aria-hidden="true">→</span>
            </button>
            <button
              type="button"
              onClick={() => setCursor(new Date())}
              className="min-h-10 shrink-0 border border-ink/15 px-3 py-2.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/55 transition hover:border-gold hover:text-midnight sm:ml-1 sm:py-2"
            >
              Today
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {KINDS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setKind(option.id)}
                className={cn(
                  "min-h-10 border px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] transition",
                  kind === option.id
                    ? "border-gold bg-gold/15 text-midnight"
                    : "border-ink/15 text-ink/50 hover:border-gold hover:text-midnight",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="mt-8 text-sm text-ink/45">Loading the calendar and gatherings…</p>
        ) : !calendar ? (
          <p className="mt-8 text-sm text-ink/45">
            The gatherings could not be loaded right now. Please try again in a moment.
          </p>
        ) : (
          <>
            {view === "month" ? (
              <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                <div className="border border-ink/10 bg-white">
                  <div className="grid grid-cols-7 border-b border-ink/10">
                    {WEEKDAYS.map((label) => (
                      <p
                        key={label}
                        className="px-2 py-2 text-center text-[9.5px] font-semibold uppercase tracking-[0.14em] text-ink/40"
                      >
                        {label}
                      </p>
                    ))}
                  </div>
                  <div className="grid grid-cols-7">
                    {Array.from({ length: leading }, (_, index) => (
                      <div key={`blank-${index}`} className="min-h-[82px] border-b border-r border-ink/5 bg-parchment/40" />
                    ))}
                    {days.map((day) => (
                      <div
                        key={day.date}
                                                  className={cn(
                          "min-h-[72px] border-b border-r border-ink/5 p-1.5 sm:min-h-[82px] sm:p-2",
                          day.feast ? "bg-gold/10" : "bg-white",
                          day.is_today ? "ring-1 ring-inset ring-gold" : "",
                        )}
                      >
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="text-sm font-semibold text-midnight">{Number(day.date.slice(8))}</span>
                          <span className="hidden text-[9px] uppercase tracking-wide text-ink/35 sm:inline">
                            {day.hebrew_day} {day.hebrew_month_name}
                          </span>
                        </div>
                        {day.feast ? (
                          <p className="mt-1 break-all text-[9px] font-semibold uppercase leading-tight tracking-normal text-gold sm:break-normal sm:tracking-wide">
                            {day.feast}
                          </p>
                        ) : null}
                        <div className="mt-1 flex flex-wrap gap-1">
                          {(eventDates.get(day.date) ?? []).slice(0, 3).map((event) => (
                            <span
                              key={`${event.id}-${event.starts_at}`}
                              className={cn(
                                "h-1.5 w-1.5 rounded-full",
                                event.kind === "digital" ? "bg-gold" : "bg-midnight",
                              )}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  {events.length ? (
                    events.map((event) => <EventCard key={`${event.id}-${event.starts_at}`} event={event} />)
                  ) : (
                    <p className="border border-ink/10 bg-white px-5 py-10 text-center text-sm text-ink/45">
                      No gatherings in this month yet.
                    </p>
                  )}
                </div>
              </div>
            ) : null}

            {view === "week" ? (
              <>
                <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
                  {days.map((day) => (
                    <div
                      key={day.date}
                      className={cn(
                        "min-h-[9rem] border border-ink/10 bg-white p-3",
                        day.feast ? "border-gold/50 bg-gold/[0.06]" : "",
                        day.is_today ? "border-gold" : "",
                      )}
                    >
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/40">
                        {day.weekday_label.slice(0, 3)}
                      </p>
                      <p className="mt-1 font-display text-2xl text-midnight">{Number(day.date.slice(8))}</p>
                      <p className="text-[10px] text-gold">
                        {day.hebrew_day} {day.hebrew_month_name}
                      </p>
                      {day.feast ? (
                        <p className="mt-1 text-[9.5px] font-semibold uppercase tracking-wide text-midnight/70">
                          {day.feast}
                        </p>
                      ) : null}
                      <div className="mt-2 space-y-1.5">
                        {(eventDates.get(day.date) ?? []).map((event) => (
                          <p
                            key={`${event.id}-${event.starts_at}`}
                            className="border-l-2 border-gold/60 pl-2 text-[11px] leading-snug text-ink/70"
                          >
                            {event.title}
                            <span className="block text-[10px] text-ink/40">{event.time}</span>
                          </p>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-8 grid gap-3 sm:grid-cols-2">
                  {events.length ? (
                    events.map((event) => <EventCard key={`${event.id}-${event.starts_at}`} event={event} />)
                  ) : (
                    <p className="border border-ink/10 bg-white px-5 py-10 text-center text-sm text-ink/45 sm:col-span-2">
                      No gatherings this week yet.
                    </p>
                  )}
                </div>
              </>
            ) : null}

            {view === "year" ? (
              <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {yearMonths.map((month) => (
                  <button
                    key={month.index}
                    type="button"
                    onClick={() => {
                      setCursor(new Date(cursor.getFullYear(), month.index, 1));
                      setView("month");
                    }}
                    className="border border-ink/10 bg-white p-5 text-left transition hover:border-gold"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-xl text-midnight">{month.label}</span>
                      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gold">
                        {month.count} {month.count === 1 ? "gathering" : "gatherings"}
                      </span>
                    </div>
                    <p className="mt-1 text-[10.5px] uppercase tracking-[0.14em] text-ink/40">
                      {month.hebrew.length ? month.hebrew.join(" / ") : "\u00a0"}
                    </p>
                    {month.feasts.length ? (
                      <ul className="mt-3 space-y-1">
                        {month.feasts.map((feast) => (
                          <li key={feast} className="text-[11px] text-ink/60">
                            {feast}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-ink/10 pt-5 text-[10.5px] uppercase tracking-[0.14em] text-ink/40">
              <span className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-midnight" aria-hidden="true" /> In person
              </span>
              <span className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden="true" /> Digital
              </span>
              <span>Gold days are appointed times on the Hebrew calendar.</span>
            </div>
          </>
        )}
      </section>
    </>
  );
}

function EventCard({ event }: { event: GatheringEvent }) {
  const digital = event.kind === "digital";
  return (
    <article className="border border-ink/10 bg-white p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "inline-flex border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em]",
            digital ? "border-gold/40 bg-gold/10 text-midnight" : "border-midnight/20 bg-midnight/[0.04] text-midnight",
          )}
        >
          {event.kind_label}
        </span>
        {event.recurrence === "weekly" ? (
          <span className="inline-flex border border-ink/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/45">
            Weekly
          </span>
        ) : null}
      </div>
      <h3 className="mt-3 font-display text-xl text-midnight">{event.title}</h3>
      <p className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink/45">
        {event.date_label} · {event.time}
        {event.end_time ? ` to ${event.end_time}` : ""}
      </p>
      <p className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold">{event.hebrew_label}</p>
      {event.description ? (
        <p className="mt-3 text-sm leading-relaxed text-ink/65">{event.description}</p>
      ) : null}
      <p className="mt-3 text-xs text-ink/45">
        {event.location || (digital ? "Online" : "In person")}
      </p>
      {event.url ? (
        <a
          href={safeHref(event.url)}
          target="_blank"
          rel="noreferrer"
          className="mt-4 inline-flex border border-gold bg-gold px-4 py-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#151a2b] transition hover:bg-[#c69c55]"
        >
          Join on Zoom
        </a>
      ) : digital ? (
        <p className="mt-2 text-xs text-ink/45">
          The ministry sends the join link with the weekly announcement.
        </p>
      ) : null}
    </article>
  );
}

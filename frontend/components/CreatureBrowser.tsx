"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/config";
import { safeHref } from "@/lib/safeUrl";
import { getCreatures } from "@/lib/learn";
import type { CreaturePayload } from "@/lib/learn";

const VERDICTS = [
  { id: "all", label: "All" },
  { id: "clean", label: "Clean" },
  { id: "unclean", label: "Unclean" },
  { id: "unresolved", label: "Unresolved" },
];

const DOMAINS = [
  { id: "all", label: "Every realm" },
  { id: "land", label: "Land" },
  { id: "water", label: "Water" },
  { id: "birds", label: "Birds" },
  { id: "insects", label: "Insects" },
  { id: "other", label: "Other" },
];

const PAGE_SIZE = 36;

export default function CreatureBrowser() {
  const [data, setData] = useState<CreaturePayload | null>(null);
  const [verdict, setVerdict] = useState("all");
  const [domain, setDomain] = useState("all");
  const [input, setInput] = useState("");
  const [term, setTerm] = useState("");
  const [shown, setShown] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    getCreatures({ q: term, domain, verdict })
      .then((payload) => {
        if (!alive) return;
        setData(payload);
        setShown(PAGE_SIZE);
        if (!payload) setError("The records could not be loaded right now.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [term, domain, verdict]);

  const creatures = data?.creatures ?? [];
  const visible = creatures.slice(0, shown);

  return (
    <section className="container-page py-10 sm:py-14">
      <div className="flex flex-col gap-5 border-b border-ink/10 pb-6">
        <div className="flex flex-wrap gap-2">
          {VERDICTS.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setVerdict(option.id)}
              className={cn(
                "border px-3.5 py-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] transition",
                verdict === option.id
                  ? "border-midnight bg-midnight text-parchment"
                  : "border-ink/15 text-ink/55 hover:border-gold hover:text-midnight",
              )}
            >
              {option.label}
              {data?.verdicts?.[option.id] ? ` (${data.verdicts[option.id]})` : ""}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {DOMAINS.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setDomain(option.id)}
              className={cn(
                "border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] transition",
                domain === option.id
                  ? "border-gold bg-gold/15 text-midnight"
                  : "border-ink/10 text-ink/45 hover:border-gold hover:text-midnight",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            setTerm(input.trim());
          }}
          className="flex gap-2"
        >
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Search a creature or a group, such as camel or fish"
            className="field-input flex-1"
            aria-label="Search the creature records"
          />
          <button type="submit" className="btn-dark px-5 py-2.5 text-[10.5px]">
            Search
          </button>
          {term ? (
            <button
              type="button"
              onClick={() => {
                setInput("");
                setTerm("");
              }}
              className="btn-quiet px-4 py-2.5 text-[10.5px]"
            >
              Clear
            </button>
          ) : null}
        </form>
      </div>

      {error ? (
        <p className="mt-6 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      ) : null}

      <p className="mt-5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink/40">
        {loading
          ? "Weighing the records…"
          : `${creatures.length} ${creatures.length === 1 ? "record" : "records"}${
              data && data.total !== creatures.length ? ` of ${data.total}` : ""
            }`}
      </p>

      {!loading && !creatures.length ? (
        <p className="mt-4 border border-ink/10 bg-white px-6 py-12 text-center text-sm text-ink/50">
          Nothing matches that search. Try another name, or clear the filters.
        </p>
      ) : null}

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {visible.map((creature) => (
          <article key={creature.id} className="border border-ink/10 bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-xl leading-tight text-midnight">{creature.name}</h2>
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/40">
                  {creature.group_name || creature.domain}
                </p>
              </div>
              <span
                className={cn(
                  "border px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[0.14em]",
                  creature.verdict === "clean"
                    ? "border-gold/50 bg-gold/15 text-midnight"
                    : creature.verdict === "unclean"
                      ? "border-midnight/25 bg-midnight/[0.06] text-midnight"
                      : "border-ink/15 text-ink/45",
                )}
              >
                {creature.verdict}
              </span>
            </div>

            {creature.reason ? (
              <p className="mt-3 text-sm leading-relaxed text-ink/70">{creature.reason}</p>
            ) : null}

            {creature.torah ? (
              <p className="mt-3 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold">
                {creature.torah}
              </p>
            ) : null}

            {creature.science ? (
              <details className="mt-3 border-t border-ink/10 pt-3">
                <summary className="flex min-h-10 cursor-pointer items-center text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink/50 transition hover:text-midnight">
                  The observable evidence
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-ink/60">{creature.science}</p>
              </details>
            ) : null}

            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="text-[9.5px] uppercase tracking-[0.14em] text-ink/35">
                {creature.domain} · confidence {creature.confidence || "unstated"}
              </span>
              {creature.wiki_url ? (
                <a
                  href={safeHref(creature.wiki_url)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-10 items-center text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/40 underline decoration-gold/40 underline-offset-4 transition hover:text-midnight"
                >
                  Source
                </a>
              ) : null}
            </div>
          </article>
        ))}
      </div>

      {shown < creatures.length ? (
        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={() => setShown((current) => current + PAGE_SIZE)}
            className="btn-quiet px-6 py-3 text-[10.5px]"
          >
            Show more records
          </button>
        </div>
      ) : null}
    </section>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AUDIO_KIND_LABELS, audioApi, type AudioCreator, type AudioItem, type AudioKind } from "@/lib/audio";

const KINDS: { value: "all" | AudioKind; label: string }[] = [
  { value: "all", label: "Everything" },
  { value: "music", label: "Music" },
  { value: "podcast", label: "Podcasts" },
  { value: "audiobook", label: "Audio books" },
  { value: "teaching", label: "Teachings" },
];

export default function AudioLibrary() {
  const [items, setItems] = useState<AudioItem[] | null>(null);
  const [creators, setCreators] = useState<AudioCreator[]>([]);
  const [kind, setKind] = useState<"all" | AudioKind>("all");
  const [term, setTerm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const tracked = useRef<Set<number>>(new Set());

  const track = (id: number) => {
    if (tracked.current.has(id)) return;
    tracked.current.add(id);
    audioApi.play(id).catch(() => undefined);
  };

  useEffect(() => {
    audioApi
      .library()
      .then((data) => {
        setItems(data.items);
        setCreators(data.creators);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not open the audio library."));
  }, []);

  const visible = useMemo(() => {
    const needle = term.trim().toLowerCase();
    return (items || []).filter((item) => {
      if (kind !== "all" && item.kind !== kind) return false;
      if (!needle) return true;
      return `${item.title} ${item.description} ${item.category} ${item.creator.display_name}`
        .toLowerCase()
        .includes(needle);
    });
  }, [items, kind, term]);

  return (
    <section className="container-page py-8 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border border-ink/10 bg-white p-5 shadow-card">
        <div>
          <p className="font-display text-lg font-semibold text-midnight">Released something for the house?</p>
          <p className="mt-1 text-sm text-ink/55">
            Approved creators share music, podcasts, audio books and teachings. The elders review every creator
            and every piece before it appears here.
          </p>
        </div>
        <Link href="/community/audio/studio" className="btn-dark px-5 py-3">
          Open your creator studio
        </Link>
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        {KINDS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setKind(option.value)}
            className={
              kind === option.value
                ? "min-h-10 bg-midnight px-4 py-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-parchment"
                : "min-h-10 border border-ink/15 px-4 py-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink/55 hover:border-gold"
            }
          >
            {option.label}
          </button>
        ))}
        <input
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Search the audio library"
          className="ml-0 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-gold sm:ml-auto sm:max-w-xs"
        />
      </div>

      {error ? (
        <p className="mt-6 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      ) : null}

      {creators.length > 0 ? (
        <div className="mt-8">
          <h2 className="font-display text-xl font-semibold text-midnight">Approved creators</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {creators.map((creator) => (
              <div key={creator.username} className="border border-ink/10 bg-white p-5">
                <p className="font-display text-lg font-semibold text-midnight">{creator.display_name}</p>
                <p className="text-[11px] uppercase tracking-[0.14em] text-ink/40">@{creator.username}</p>
                {creator.bio ? <p className="mt-2 text-sm leading-relaxed text-ink/65">{creator.bio}</p> : null}
                <Link
                  href={`/community/${creator.username}`}
                  className="mt-3 inline-flex min-h-10 items-center text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold hover:underline"
                >
                  View the creator profile
                </Link>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {items === null ? (
        <p className="mt-8 text-sm text-ink/50">Opening the shelves…</p>
      ) : visible.length === 0 ? (
        <p className="mt-8 border border-dashed border-ink/15 px-6 py-10 text-center text-sm text-ink/55">
          Nothing here yet. The first approved piece will appear once a creator is approved.
        </p>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          {visible.map((item) => (
            <article key={item.id} className="flex flex-col border border-ink/10 bg-white p-6 shadow-card">
              <div className="flex items-start gap-4">
                {item.cover_url ? (
                  <img
                    src={item.cover_url}
                    alt=""
                    loading="lazy"
                    className="h-20 w-20 shrink-0 border border-ink/10 object-cover"
                  />
                ) : null}
                <div className="min-w-0">
                  <p className="eyebrow">{AUDIO_KIND_LABELS[item.kind]}</p>
                  <h2 className="mt-2 font-display text-xl font-semibold text-midnight">{item.title}</h2>
                  {item.category ? (
                    <p className="mt-1 text-[10.5px] uppercase tracking-[0.14em] text-gold">{item.category}</p>
                  ) : null}
                </div>
              </div>
              {item.description ? (
                <p className="mt-3 text-sm leading-relaxed text-ink/65">{item.description}</p>
              ) : null}
              <audio
                controls
                preload="none"
                src={item.audio_url}
                onPlay={() => track(item.id)}
                className="mt-4 w-full"
              />
              {item.transcript ? (
                <details className="mt-3 border-t border-ink/10 pt-3 text-sm text-ink/60">
                  <summary className="cursor-pointer text-[10px] font-semibold uppercase tracking-[0.16em] text-gold">
                    Transcript
                  </summary>
                  <p className="mt-2 whitespace-pre-line leading-relaxed">{item.transcript}</p>
                </details>
              ) : null}
              <div className="mt-auto border-t border-ink/10 pt-4">
                <p className="text-sm font-semibold text-midnight">{item.creator.display_name}</p>
                <p className="text-[11px] uppercase tracking-[0.14em] text-ink/40">
                  @{item.creator.username} · {item.created_label} · {item.plays}{" "}
                  {item.plays === 1 ? "listen" : "listens"}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

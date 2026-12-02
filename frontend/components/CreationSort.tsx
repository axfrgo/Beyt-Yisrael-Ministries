"use client";

import { useEffect, useState } from "react";

type QuizCreature = {
  id: number;
  name: string;
  verdict: "clean" | "unclean";
  domain: string;
  group_name: string;
  reason: string;
};

const DOMAIN_LABELS: Record<string, string> = {
  land: "Walks the land",
  water: "Lives in the water",
  birds: "Flies in the air",
  insects: "Creeps on the ground",
  other: "Other",
};

export default function CreationSort() {
  const [creatures, setCreatures] = useState<QuizCreature[] | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<"clean" | "unclean" | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setCreatures(null);
    setIndex(0);
    setPicked(null);
    setScore(0);
    setFinished(false);
    fetch("/api/learn/creatures/quiz?count=10", { credentials: "same-origin" })
      .then((response) => {
        if (!response.ok) throw new Error(`The creatures did not load (${response.status}).`);
        return response.json() as Promise<{ creatures: QuizCreature[] }>;
      })
      .then((data) => {
        if (!data.creatures.length) throw new Error("No creature records are seeded yet.");
        setCreatures(data.creatures);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "The game could not start."));
  };

  useEffect(() => {
    load();
  }, []);

  if (error) {
    return (
      <div className="container-page py-16">
        <p className="rounded-2xl border-2 border-[#ffdfe0] bg-[#fff5f5] px-4 py-3 text-sm font-semibold text-[#ea2b2b]">{error}</p>
      </div>
    );
  }

  if (!creatures || !creatures.length) {
    return (
      <div className="container-page py-16">
        <p className="text-sm font-semibold text-[#777]">Gathering the creatures…</p>
      </div>
    );
  }

  if (finished) {
    return (
      <div className="container-page py-10 sm:py-14">
        <div className="mx-auto max-w-lg rounded-3xl border-2 border-[#e5e5e5] p-8 text-center">
          <p className="text-sm font-extrabold uppercase tracking-[0.18em] text-[#58a700]">Round complete</p>
          <h2 className="mt-2 text-3xl font-extrabold text-[#3c3c3c]">{score} of {creatures.length}</h2>
          <p className="mt-2 text-sm font-semibold leading-relaxed text-[#777]">
            {score === creatures.length
              ? "Every creature sorted rightly. The Torah test is settling in."
              : "Every round teaches the eye to look at the feet, the fins and the wings before deciding."}
          </p>
          <button
            type="button"
            onClick={load}
            className="mt-6 w-full rounded-2xl border-b-4 border-[#58a700] bg-[#58cc02] px-5 py-3.5 text-sm font-extrabold uppercase tracking-wide text-white active:border-b-0 active:translate-y-1"
          >
            Another ten
          </button>
        </div>
      </div>
    );
  }

  const creature = creatures[index];
  const correct = picked === creature.verdict;

  const answer = (value: "clean" | "unclean") => {
    if (picked) return;
    setPicked(value);
    if (value === creature.verdict) setScore((current) => current + 1);
  };

  const next = () => {
    if (index + 1 >= creatures.length) {
      setFinished(true);
      return;
    }
    setIndex((current) => current + 1);
    setPicked(null);
  };

  return (
    <div className="container-page py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center justify-between text-sm font-extrabold text-[#777]">
          <span>
            {index + 1} of {creatures.length}
          </span>
          <span>{score} right</span>
        </div>
        <div className="mt-3 h-4 overflow-hidden rounded-full bg-[#e5e5e5]">
          <div
            className="h-full rounded-full bg-[#58cc02] transition-all"
            style={{ width: `${Math.round(((index + (picked ? 1 : 0)) / creatures.length) * 100)}%` }}
          />
        </div>

        <div className="mt-6 rounded-3xl border-2 border-[#e5e5e5] bg-white p-8 text-center">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#afafaf]">
            {DOMAIN_LABELS[creature.domain] || "A creature"}
            {creature.group_name ? ` · ${creature.group_name}` : ""}
          </p>
          <h2 className="mt-4 text-3xl font-extrabold capitalize text-[#3c3c3c]">{creature.name}</h2>
          <p className="mt-2 text-sm font-semibold text-[#777]">Is it clean or unclean?</p>

          <div className="mt-7 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => answer("clean")}
              disabled={Boolean(picked)}
              className="rounded-2xl border-2 border-b-4 px-4 py-5 text-base font-extrabold uppercase tracking-wide transition active:border-b-2 active:translate-y-0.5"
              style={
                picked === "clean"
                  ? { borderColor: "#58a700", backgroundColor: "#d7ffb8", color: "#58a700" }
                  : { borderColor: "#e5e5e5", color: "#58a700" }
              }
            >
              Clean
            </button>
            <button
              type="button"
              onClick={() => answer("unclean")}
              disabled={Boolean(picked)}
              className="rounded-2xl border-2 border-b-4 px-4 py-5 text-base font-extrabold uppercase tracking-wide transition active:border-b-2 active:translate-y-0.5"
              style={
                picked === "unclean"
                  ? { borderColor: "#c91f1f", backgroundColor: "#ffdfe0", color: "#ea2b2b" }
                  : { borderColor: "#e5e5e5", color: "#ea2b2b" }
              }
            >
              Unclean
            </button>
          </div>
        </div>

        {picked ? (
          <div
            className="mt-4 rounded-2xl p-5"
            style={{ backgroundColor: correct ? "#d7ffb8" : "#ffdfe0" }}
          >
            <p className="text-base font-extrabold" style={{ color: correct ? "#58a700" : "#ea2b2b" }}>
              {correct ? "Correct" : `Not quite. It is ${creature.verdict}.`}
            </p>
            {creature.reason ? (
              <p className="mt-1 text-sm font-semibold leading-relaxed text-[#5b5b5b]">{creature.reason}</p>
            ) : null}
            <button
              type="button"
              onClick={next}
              className="mt-4 w-full rounded-2xl border-b-4 border-[#58a700] bg-[#58cc02] px-5 py-3.5 text-sm font-extrabold uppercase tracking-wide text-white active:border-b-0 active:translate-y-1"
            >
              {index + 1 >= creatures.length ? "See the round" : "Continue"}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

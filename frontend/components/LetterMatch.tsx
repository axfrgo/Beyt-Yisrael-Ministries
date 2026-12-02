"use client";

import { useEffect, useState } from "react";
import type { HebrewLetter } from "@/lib/learn";

type Card = {
  id: string;
  pair: string;
  label: string;
  script: boolean;
};

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

function buildDeck(letters: HebrewLetter[]): Card[] {
  const picked = shuffle(letters).slice(0, 6);
  return shuffle(
    picked.flatMap((letter) => [
      { id: `${letter.position}-glyph`, pair: String(letter.position), label: letter.modern, script: true },
      { id: `${letter.position}-name`, pair: String(letter.position), label: letter.name, script: false },
    ]),
  );
}

export default function LetterMatch() {
  const [letters, setLetters] = useState<HebrewLetter[] | null>(null);
  const [deck, setDeck] = useState<Card[]>([]);
  const [flipped, setFlipped] = useState<string[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = (source: HebrewLetter[]) => {
    setDeck(buildDeck(source));
    setFlipped([]);
    setMatched([]);
    setMoves(0);
    setLocked(false);
  };

  useEffect(() => {
    let active = true;
    fetch("/api/learn/letters", { credentials: "same-origin" })
      .then((response) => {
        if (!response.ok) throw new Error(`The letters did not load (${response.status}).`);
        return response.json() as Promise<{ letters: HebrewLetter[] }>;
      })
      .then((data) => {
        if (!active) return;
        setLetters(data.letters);
        start(data.letters);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "The game could not start.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (flipped.length !== 2) return;
    const [first, second] = flipped.map((id) => deck.find((card) => card.id === id));
    if (!first || !second) return;
    setMoves((value) => value + 1);
    if (first.pair === second.pair) {
      setMatched((current) => [...current, first.pair]);
      setFlipped([]);
      return;
    }
    setLocked(true);
    const timer = window.setTimeout(() => {
      setFlipped([]);
      setLocked(false);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [deck, flipped]);

  if (error) {
    return (
      <div className="container-page py-16">
        <p className="rounded-2xl border-2 border-[#ffdfe0] bg-[#fff5f5] px-4 py-3 text-sm font-semibold text-[#ea2b2b]">{error}</p>
      </div>
    );
  }

  const done = matched.length === 6;

  return (
    <div className="container-page py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center justify-between text-sm font-extrabold text-[#777]">
          <span>{moves} moves</span>
          <span>{matched.length} of 6 pairs</span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {deck.map((card) => {
            const open = flipped.includes(card.id) || matched.includes(card.pair);
            const isMatched = matched.includes(card.pair);
            return (
              <button
                key={card.id}
                type="button"
                disabled={locked || open || done}
                onClick={() => setFlipped((current) => [...current, card.id])}
                className="flex aspect-square items-center justify-center rounded-2xl border-2 border-b-4 p-2 transition active:border-b-2 active:translate-y-0.5"
                style={{
                  borderColor: isMatched ? "#58a700" : open ? "#1cb0f6" : "#e5e5e5",
                  backgroundColor: isMatched ? "#d7ffb8" : open ? "#ddf4ff" : "#ffffff",
                }}
              >
                {open ? (
                  <span
                    className={
                      card.script
                        ? "font-scripture text-3xl sm:text-4xl"
                        : "text-sm font-extrabold sm:text-base"
                    }
                    style={{ color: isMatched ? "#58a700" : "#3c3c3c" }}
                    dir={card.script ? "rtl" : "ltr"}
                  >
                    {card.label}
                  </span>
                ) : (
                  <span className="text-2xl font-extrabold text-[#afafaf]">?</span>
                )}
              </button>
            );
          })}
        </div>

        {done ? (
          <div className="mt-6 rounded-3xl border-2 border-[#e5e5e5] p-6 text-center">
            <p className="text-sm font-extrabold uppercase tracking-[0.18em] text-[#58a700]">Every pair found</p>
            <p className="mt-2 text-lg font-extrabold text-[#3c3c3c]">{moves} moves</p>
            <p className="mt-1 text-sm font-semibold text-[#777]">Fewer moves means the letters are coming faster.</p>
            <button
              type="button"
              onClick={() => letters && start(letters)}
              className="mt-4 w-full rounded-2xl border-b-4 border-[#58a700] bg-[#58cc02] px-5 py-3.5 text-sm font-extrabold uppercase tracking-wide text-white active:border-b-0 active:translate-y-1"
            >
              Shuffle again
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => letters && start(letters)}
            className="mt-6 w-full rounded-2xl border-2 border-b-4 border-[#e5e5e5] px-5 py-3 text-sm font-extrabold uppercase tracking-wide text-[#1cb0f6]"
          >
            New deck
          </button>
        )}
      </div>
    </div>
  );
}

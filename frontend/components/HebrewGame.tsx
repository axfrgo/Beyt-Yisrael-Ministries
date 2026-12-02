"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { HebrewLetter } from "@/lib/learn";

type Question = {
  id: string;
  prompt: string;
  display: string;
  script: boolean;
  options: string[];
  answer: string;
  explain: string;
};

type Progress = {
  best: number;
  streak: number;
  last: string;
  energy: number;
  energyAt: number;
  giftAt: string;
};

const STORAGE_KEY = "bym-hebrew-progress-v2";
const ROUND_LENGTH = 10;
const MAX_ENERGY = 5;
const REFILL_MS = 15 * 60 * 1000;
const GIVE_HREF = "/give#give-form";

const GREEN = "#58cc02";
const GREEN_DARK = "#58a700";
const RED = "#ea2b2b";
const INK = "#4b4b4b";

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

function pickOptions(answer: string, pool: string[]): string[] {
  const others = shuffle([...new Set(pool.filter((value) => value && value !== answer))]).slice(0, 3);
  return shuffle([answer, ...others]);
}

function buildRound(letters: HebrewLetter[]): Question[] {
  const names = letters.map((letter) => letter.name);
  const glyphs = letters.map((letter) => letter.modern);
  const meanings = letters.map((letter) => letter.meaning).filter(Boolean);
  const questions: Question[] = [];

  for (const letter of letters) {
    questions.push({
      id: `glyph-${letter.position}`,
      prompt: "Which letter is this?",
      display: letter.modern,
      script: true,
      options: pickOptions(letter.name, names),
      answer: letter.name,
      explain: `${letter.name} sounds like ${letter.sound.toLowerCase()}.`,
    });
    questions.push({
      id: `name-${letter.position}`,
      prompt: `Which letter is ${letter.name}?`,
      display: letter.translit,
      script: false,
      options: pickOptions(letter.modern, glyphs),
      answer: letter.modern,
      explain: `${letter.name} is written ${letter.modern}. ${letter.cue}.`,
    });
    if (letter.meaning) {
      questions.push({
        id: `word-${letter.position}`,
        prompt: "What does this word mean?",
        display: letter.word,
        script: true,
        options: pickOptions(letter.meaning, meanings),
        answer: letter.meaning,
        explain: `${letter.word} (${letter.word_translit}) means ${letter.meaning}.`,
      });
    }
  }

  return shuffle(questions).slice(0, ROUND_LENGTH);
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function yesterday(): string {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return date.toISOString().slice(0, 10);
}

function withRegen(progress: Progress, now = Date.now()): Progress {
  if (progress.energy >= MAX_ENERGY) {
    return progress.energyAt === now ? progress : { ...progress, energy: MAX_ENERGY, energyAt: now };
  }
  const gained = Math.floor((now - progress.energyAt) / REFILL_MS);
  if (gained <= 0) return progress;
  const energy = Math.min(MAX_ENERGY, progress.energy + gained);
  return {
    ...progress,
    energy,
    energyAt: energy >= MAX_ENERGY ? now : progress.energyAt + gained * REFILL_MS,
  };
}

function readProgress(): Progress {
  const now = Date.now();
  const fresh: Progress = { best: 0, streak: 0, last: "", energy: MAX_ENERGY, energyAt: now, giftAt: "" };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fresh;
    const parsed = JSON.parse(raw) as Partial<Progress>;
    const saved: Progress = {
      best: Number(parsed.best) || 0,
      streak: Number(parsed.streak) || 0,
      last: typeof parsed.last === "string" ? parsed.last : "",
      energy: Math.min(MAX_ENERGY, Math.max(0, Math.floor(Number(parsed.energy) ?? MAX_ENERGY))),
      energyAt: Number(parsed.energyAt) || now,
      giftAt: typeof parsed.giftAt === "string" ? parsed.giftAt : "",
    };
    return withRegen(saved, now);
  } catch {
    return fresh;
  }
}

function saveProgress(progress: Progress) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* private browsing */
  }
}

function nextStreak(progress: Progress): number {
  if (progress.last === today()) return progress.streak || 1;
  if (progress.last === yesterday()) return (progress.streak || 0) + 1;
  return 1;
}

function Heart({ className = "" }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M12 20s-7-4.6-7-9.4A4.1 4.1 0 0 1 12 7a4.1 4.1 0 0 1 7 3.6C19 15.4 12 20 12 20z"
        fill="currentColor"
      />
    </svg>
  );
}

function Flame({ className = "" }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M12 3c1 3.2-1.6 4.4-2.4 6.3-.7 1.6-.2 2.7.8 3.4.3-1.7 1.4-2.7 2.4-3.6 2.4 2 4.2 4.3 3.7 7.1A6.5 6.5 0 0 1 12 21a6.5 6.5 0 0 1-6.5-6.2C5.4 10.4 9.8 8 12 3z"
        fill="currentColor"
      />
    </svg>
  );
}

export default function HebrewGame() {
  const [letters, setLetters] = useState<HebrewLetter[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [xp, setXp] = useState(0);
  const [finished, setFinished] = useState(false);
  const [progress, setProgress] = useState<Progress>({
    best: 0,
    streak: 0,
    last: "",
    energy: MAX_ENERGY,
    energyAt: 0,
    giftAt: "",
  });
  const [now, setNow] = useState(() => Date.now());
  const [giftNote, setGiftNote] = useState<string | null>(null);
  const [checkingGift, setCheckingGift] = useState(false);

  const checkGiftFor = async (current: Progress) => {
    setCheckingGift(true);
    try {
      const response = await fetch("/api/community/gifts/me", { credentials: "same-origin" });
      if (response.status === 401) {
        setGiftNote("Sign in before giving, so the game can see the gift.");
        return;
      }
      if (!response.ok) return;
      const data = (await response.json()) as { last_gift_at: string };
      if (data.last_gift_at && data.last_gift_at !== current.giftAt) {
        const updated: Progress = {
          ...current,
          energy: MAX_ENERGY,
          energyAt: Date.now(),
          giftAt: data.last_gift_at,
        };
        setProgress(updated);
        saveProgress(updated);
        setFailed(false);
        setGiftNote("Thank you. Your gift was seen and your energy is full.");
      } else if (!data.last_gift_at) {
        setGiftNote("No gift is recorded on your account yet.");
      } else {
        setGiftNote("No new gift since your energy was last filled.");
      }
    } catch {
      setGiftNote("Could not check just now. Try again in a moment.");
    } finally {
      setCheckingGift(false);
    }
  };

  useEffect(() => {
    const saved = readProgress();
    setProgress(saved);
    void checkGiftFor(saved);
    let active = true;
    fetch("/api/learn/letters", { credentials: "same-origin" })
      .then((response) => {
        if (!response.ok) throw new Error(`The letters did not load (${response.status}).`);
        return response.json() as Promise<{ letters: HebrewLetter[] }>;
      })
      .then((data) => {
        if (!active) return;
        if (!data.letters.length) throw new Error("No letters are seeded yet.");
        setLetters(data.letters);
        setQuestions(buildRound(data.letters));
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "The game could not start.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (progress.energy >= MAX_ENERGY) return;
    const timer = window.setInterval(() => {
      setNow(Date.now());
      setProgress((current) => {
        const next = withRegen(current, Date.now());
        if (next !== current) saveProgress(next);
        return next;
      });
    }, 30000);
    return () => window.clearInterval(timer);
  }, [progress.energy]);

  const question = questions[index];
  const total = questions.length;

  const persist = (next: Progress) => {
    const value = withRegen(next);
    setProgress(value);
    saveProgress(value);
  };

  const answer = (option: string) => {
    if (!question || picked) return;
    setPicked(option);
    if (option === question.answer) {
      setXp((value) => value + 10);
      return;
    }
    const energy = Math.max(0, progress.energy - 1);
    persist({ ...progress, energy });
    if (energy <= 0) setFailed(true);
  };

  const finish = () => {
    setFinished(true);
    const updated: Progress = {
      ...progress,
      best: Math.max(progress.best, xp),
      streak: nextStreak(progress),
      last: today(),
    };
    setProgress(updated);
    saveProgress(updated);
  };

  const advance = () => {
    if (failed || index + 1 >= total) {
      finish();
      return;
    }
    setIndex((value) => value + 1);
    setPicked(null);
  };

  const startRound = () => {
    if (!letters || progress.energy <= 0) return;
    setQuestions(buildRound(letters));
    setIndex(0);
    setPicked(null);
    setFailed(false);
    setXp(0);
    setFinished(false);
    setNow(Date.now());
  };

  const minutesToEnergy = useMemo(() => {
    if (progress.energy >= MAX_ENERGY) return 0;
    return Math.max(1, Math.ceil((REFILL_MS - (now - progress.energyAt)) / 60000));
  }, [now, progress.energy, progress.energyAt]);

  const progressWidth = useMemo(() => {
    if (!total) return 0;
    return Math.round(((index + (picked ? 1 : 0)) / total) * 100);
  }, [index, picked, total]);

  if (error) {
    return (
      <div className="container-page py-16">
        <p className="rounded-2xl border-2 border-[#ffdfe0] bg-[#fff5f5] px-4 py-3 text-sm font-semibold text-[#ea2b2b]">
          {error}
        </p>
      </div>
    );
  }

  if (!letters || !question) {
    return (
      <div className="container-page py-16">
        <p className="text-sm font-semibold text-[#777]">Shuffling the letters…</p>
      </div>
    );
  }

  const outOfEnergy = progress.energy <= 0 && !finished;

  if (outOfEnergy) {
    return (
      <div className="container-page py-10 sm:py-14">
        <div className="mx-auto max-w-lg rounded-3xl border-2 border-[#e5e5e5] p-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#ffdfe0] text-[#ea2b2b]">
            <Heart className="h-8 w-8" />
          </div>
          <h2 className="mt-4 text-2xl font-extrabold text-[#3c3c3c]">You are out of energy</h2>
          <p className="mt-2 text-sm font-semibold leading-relaxed text-[#777]">
            Energy refills on its own, one every 15 minutes. Nothing here is sold. When a gift is
            recorded on your signed-in account, it refills at once with no button to press.
          </p>
          <p className="mt-4 text-sm font-extrabold text-[#1cb0f6]">
            Next energy in about {minutesToEnergy} {minutesToEnergy === 1 ? "minute" : "minutes"}
          </p>
          {giftNote ? (
            <p className="mt-3 rounded-2xl bg-[#f7f7f7] px-4 py-3 text-[13px] font-semibold text-[#5b5b5b]">
              {giftNote}
            </p>
          ) : null}
          <div className="mt-6 flex flex-col gap-3">
            <Link
              href={GIVE_HREF}
              className="rounded-2xl border-b-4 border-[#58a700] bg-[#58cc02] px-5 py-3.5 text-sm font-extrabold uppercase tracking-wide text-white active:border-b-0 active:translate-y-1"
            >
              Give to the care fund
            </Link>
            <button
              type="button"
              disabled={checkingGift}
              onClick={() => checkGiftFor(progress)}
              className="rounded-2xl border-2 border-b-4 border-[#e5e5e5] px-5 py-3.5 text-sm font-extrabold uppercase tracking-wide text-[#1cb0f6] active:border-b-2 active:translate-y-0.5 disabled:text-[#afafaf]"
            >
              {checkingGift ? "Checking…" : "Check for my gift"}
            </button>
          </div>
          <p className="mt-4 text-[11px] font-semibold text-[#afafaf]">
            Sign in before giving so the gift is tied to your account. Gifts are pledges until the
            ministry confirms the payment.
          </p>
          <Link href="/learn/games" className="mt-4 inline-block text-xs font-bold text-[#afafaf] hover:underline">
            Back to the game library
          </Link>
        </div>
      </div>
    );
  }

  if (finished) {
    const perfect = xp >= total * 10;
    return (
      <div className="container-page py-10 sm:py-14">
        <div className="mx-auto max-w-lg rounded-3xl border-2 border-[#e5e5e5] p-8 text-center">
          <p className="text-sm font-extrabold uppercase tracking-[0.18em]" style={{ color: GREEN }}>
            {perfect ? "Perfect round" : "Round complete"}
          </p>
          <h2 className="mt-2 text-3xl font-extrabold text-[#3c3c3c]">{xp} XP</h2>
          <p className="mt-2 text-sm font-semibold leading-relaxed text-[#777]">
            {perfect
              ? "Every letter answered rightly. Your ear is learning the house tongue."
              : "Every round teaches the eye and the ear. Come back and the letters come faster."}
          </p>
          <div className="mt-6 grid grid-cols-3 gap-3">
            <div className="rounded-2xl border-2 border-[#e5e5e5] px-3 py-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#afafaf]">Best</p>
              <p className="mt-1 text-xl font-extrabold text-[#3c3c3c]">{progress.best}</p>
            </div>
            <div className="rounded-2xl border-2 border-[#e5e5e5] px-3 py-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#afafaf]">Streak</p>
              <p className="mt-1 flex items-center justify-center gap-1 text-xl font-extrabold text-[#ff9600]">
                <Flame className="h-5 w-5" /> {progress.streak}
              </p>
            </div>
            <div className="rounded-2xl border-2 border-[#e5e5e5] px-3 py-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#afafaf]">Energy</p>
              <p className="mt-1 flex items-center justify-center gap-1 text-xl font-extrabold text-[#ea2b2b]">
                <Heart className="h-5 w-5" /> {progress.energy}
              </p>
            </div>
          </div>
          <div className="mt-7 flex flex-col gap-3">
            <button
              type="button"
              onClick={startRound}
              disabled={progress.energy <= 0}
              className="rounded-2xl border-b-4 border-[#58a700] bg-[#58cc02] px-5 py-3.5 text-sm font-extrabold uppercase tracking-wide text-white active:border-b-0 active:translate-y-1 disabled:border-b-2 disabled:bg-[#e5e5e5] disabled:text-[#afafaf]"
            >
              {progress.energy > 0 ? "Another round" : "Out of energy"}
            </button>
            <Link
              href="/learn/alphabet"
              className="rounded-2xl border-2 border-b-4 border-[#e5e5e5] px-5 py-3.5 text-sm font-extrabold uppercase tracking-wide text-[#1cb0f6]"
            >
              Study the letters
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const correct = picked === question.answer;

  return (
    <div className="container-page py-6 sm:py-10">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-sm font-extrabold text-[#ff9600]">
            <Flame /> {progress.streak}
          </span>
          <span className="flex items-center gap-1.5 text-sm font-extrabold text-[#ea2b2b]">
            <Heart /> {progress.energy}
          </span>
          <span className="text-sm font-extrabold text-[#afafaf]">{xp} XP</span>
        </div>

        <div className="mt-3 h-4 overflow-hidden rounded-full bg-[#e5e5e5]">
          <div
            className="relative h-full rounded-full transition-all duration-300"
            style={{ width: `${progressWidth}%`, backgroundColor: GREEN }}
          >
            <span className="absolute inset-x-2 top-1 h-1 rounded-full bg-white/30" />
          </div>
        </div>

        <div className="mt-6 rounded-3xl border-2 border-[#e5e5e5] bg-white p-6 sm:p-8">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#afafaf]">
            Question {index + 1} of {total}
          </p>
          <h2 className="mt-2 text-xl font-extrabold sm:text-2xl" style={{ color: INK }}>
            {question.prompt}
          </h2>
          <p
            className={
              question.script
                ? "mt-6 text-center font-scripture text-6xl leading-tight sm:text-7xl"
                : "mt-6 text-center text-3xl font-extrabold"
            }
            style={{ color: INK }}
            dir={question.script ? "rtl" : "ltr"}
          >
            {question.display}
          </p>

          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {question.options.map((option) => {
              const isAnswer = option === question.answer;
              const isPicked = option === picked;
              let style: CSSProperties = { borderColor: "#e5e5e5" };
              if (picked) {
                if (isAnswer) style = { borderColor: GREEN, backgroundColor: "#d7ffb8", color: GREEN_DARK };
                else if (isPicked) style = { borderColor: RED, backgroundColor: "#ffdfe0", color: RED };
                else style = { borderColor: "#e5e5e5", color: "#afafaf" };
              }
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => answer(option)}
                  disabled={Boolean(picked)}
                  className="rounded-2xl border-2 border-b-4 px-4 py-4 text-center font-bold transition active:border-b-2 active:translate-y-0.5"
                  style={style}
                >
                  <span
                    className={question.script ? "font-display text-xl font-semibold" : "text-[15px]"}
                    dir={question.script ? "rtl" : "ltr"}
                  >
                    {option}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {picked ? (
          <div
            className="mt-4 rounded-2xl p-5"
            style={{ backgroundColor: correct ? "#d7ffb8" : "#ffdfe0" }}
          >
            <p className="text-base font-extrabold" style={{ color: correct ? GREEN_DARK : RED }}>
              {correct ? "Correct" : `Not quite. The answer is ${question.answer}.`}
            </p>
            <p className="mt-1 text-sm font-semibold leading-relaxed text-[#5b5b5b]">{question.explain}</p>
            <button
              type="button"
              onClick={advance}
              className="mt-4 w-full rounded-2xl border-b-4 px-5 py-3.5 text-sm font-extrabold uppercase tracking-wide text-white active:border-b-0 active:translate-y-1"
              style={{ backgroundColor: correct ? GREEN : RED, borderColor: correct ? GREEN_DARK : "#c91f1f" }}
            >
              {failed || index + 1 >= total ? "See the round" : "Continue"}
            </button>
          </div>
        ) : null}

        <p className="mt-6 text-center text-[11px] font-bold uppercase tracking-wide text-[#afafaf]">
          Free, no account, no ads. Gifts go to the community, never to a paywall.
        </p>
      </div>
    </div>
  );
}

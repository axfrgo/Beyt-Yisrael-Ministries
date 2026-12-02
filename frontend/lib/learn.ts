import { API_BASE } from "./config";

export type HebrewLetter = {
  position: number;
  modern: string;
  paleo: string;
  name: string;
  translit: string;
  sound: string;
  cue: string;
  word: string;
  word_translit: string;
  meaning: string;
  wiki_url: string;
};

export type Creature = {
  id: number;
  name: string;
  verdict: "clean" | "unclean" | "unresolved";
  domain: "land" | "water" | "birds" | "insects" | "other";
  group_name: string;
  reason: string;
  torah: string;
  science: string;
  confidence: string;
  wiki_url: string;
};

export type CreaturePayload = {
  total: number;
  count: number;
  verdicts: Record<string, number>;
  domains: Array<{ name: string; count: number }>;
  creatures: Creature[];
};

export type LearningOverview = {
  letters: number;
  creatures: number;
  clean: number;
  groups: number;
};

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`API ${path} responded ${response.status}`);
  }
  return (await response.json()) as T;
}

export async function getLearningOverview(): Promise<LearningOverview | null> {
  try {
    return await getJson<LearningOverview>("/api/learn");
  } catch {
    return null;
  }
}

export async function getLetters(): Promise<HebrewLetter[]> {
  try {
    const data = await getJson<{ letters: HebrewLetter[] }>("/api/learn/letters");
    return data.letters;
  } catch {
    return [];
  }
}

export async function getCreatures(params: {
  q?: string;
  domain?: string;
  verdict?: string;
}): Promise<CreaturePayload | null> {
  const query = new URLSearchParams();
  query.set("q", params.q || "");
  query.set("domain", params.domain || "all");
  query.set("verdict", params.verdict || "all");
  try {
    return await getJson<CreaturePayload>(`/api/learn/creatures?${query.toString()}`);
  } catch {
    return null;
  }
}

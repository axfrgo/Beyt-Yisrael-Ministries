import { API_BASE, assetUrl } from "./config";
import type { Campaign, Idea } from "./giving";
import type {
  CalendarPayload,
  ChapterPayload,
  DailyVerse,
  GatheringEvent,
  PageDetail,
  PageSummary,
  SearchResults,
  Settings,
} from "./types";

export const DEFAULT_SETTINGS: Settings = {
  brand: {
    name: "Beyt Yisrael Ministries",
    short_name: "Beyt Yisrael",
    tagline: "A house of Scripture, prayer, and covenant faithfulness.",
    logo_url: "",
    footer_scripture: { text: "", reference: "" },
  },
  theme: {
    primary: "#171f36",
    primary_dark: "#0f1424",
    accent: "#b58b46",
    accent_soft: "#ecdfc2",
    paper: "#faf6ee",
    ink: "#20242f",
  },
  hero: {
    image: "",
    kicker: "Beyt Yisrael Ministries",
    title: "Come and see the house of YHWH",
    subtitle: "",
    primary_label: "Read the Scriptures",
    primary_href: "/bible",
    secondary_label: "Plan your visit",
    secondary_href: "/contact",
  },
  contact: { email: "", phone: "", address: "", service_times: [] },
  social: { youtube: "", facebook: "", instagram: "" },
  bible: { translation_name: "Restored Names Edition", translation_short: "RN", note: "" },
  welcome: {
    enabled: true,
    new_text: "Welcome to the house. Read the Scriptures, meet the community, and begin the aleph-bet whenever you are ready.",
    returning_text: "Welcome back. The daily reading is waiting, the Hebrew game keeps your place, and the community has new posts.",
  },
  announcement: { enabled: false, text: "", href: "" },
  footer: { blurb: "", copyright: "Beyt Yisrael Ministries." },
};

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`API ${path} responded ${response.status}`);
  }
  return (await response.json()) as T;
}

function mergeSettings(raw: Partial<Settings>): Settings {
  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    brand: { ...DEFAULT_SETTINGS.brand, ...(raw.brand || {}) },
    theme: { ...DEFAULT_SETTINGS.theme, ...(raw.theme || {}) },
    hero: { ...DEFAULT_SETTINGS.hero, ...(raw.hero || {}) },
    contact: { ...DEFAULT_SETTINGS.contact, ...(raw.contact || {}) },
    social: { ...DEFAULT_SETTINGS.social, ...(raw.social || {}) },
    bible: { ...DEFAULT_SETTINGS.bible, ...(raw.bible || {}) },
    welcome: { ...DEFAULT_SETTINGS.welcome, ...(raw.welcome || {}) },
    announcement: { ...DEFAULT_SETTINGS.announcement, ...(raw.announcement || {}) },
    footer: { ...DEFAULT_SETTINGS.footer, ...(raw.footer || {}) },
  };
}

export async function getCampaigns(): Promise<Campaign[]> {
  try {
    return (await getJson<{ campaigns: Campaign[] }>("/api/community/campaigns")).campaigns;
  } catch {
    return [];
  }
}

export async function getIdeas(): Promise<Idea[]> {
  try {
    return (await getJson<{ ideas: Idea[] }>("/api/community/ideas")).ideas;
  } catch {
    return [];
  }
}

export async function getSettings(): Promise<Settings> {
  try {
    return mergeSettings(await getJson<Partial<Settings>>("/api/settings"));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function getNavPages(): Promise<PageSummary[]> {
  try {
    return await getJson<PageSummary[]>("/api/pages");
  } catch {
    return [];
  }
}

export async function getPage(slug: string): Promise<PageDetail | null> {
  try {
    return await getJson<PageDetail>(`/api/pages/${encodeURIComponent(slug)}`);
  } catch {
    return null;
  }
}

export async function getDaily(): Promise<DailyVerse | null> {
  try {
    return await getJson<DailyVerse>("/api/bible/daily");
  } catch {
    return null;
  }
}

export async function getChapter(book: string, chapter: number): Promise<ChapterPayload | null> {
  try {
    return await getJson<ChapterPayload>(`/api/bible/${encodeURIComponent(book)}/${chapter}`);
  } catch {
    return null;
  }
}

export async function getBooks(): Promise<{ books: import("./types").Book[]; translation: Settings["bible"] } | null> {
  try {
    return await getJson(`/api/bible/books`);
  } catch {
    return null;
  }
}

export async function searchBible(query: string, offset = 0): Promise<SearchResults> {
  try {
    return await getJson<SearchResults>(
      `/api/bible/search?q=${encodeURIComponent(query)}&limit=40&offset=${offset}`,
    );
  } catch {
    return { query, total: 0, results: [] };
  }
}

export async function getEvents(params: {
  start: string;
  end: string;
  kind?: string;
}): Promise<GatheringEvent[]> {
  try {
    const data = await getJson<{ events: GatheringEvent[] }>(
      `/api/events?start=${params.start}&end=${params.end}&kind=${params.kind || "all"}`,
    );
    return data.events;
  } catch {
    return [];
  }
}

export async function getCalendar(start: string, end: string): Promise<CalendarPayload | null> {
  try {
    return await getJson<CalendarPayload>(`/api/calendar?start=${start}&end=${end}`);
  } catch {
    return null;
  }
}

export function metadataFromSettings(settings: Settings) {
  return {
    title: {
      default: `${settings.brand.name} · ${settings.brand.tagline}`,
      template: `%s · ${settings.brand.name}`,
    },
    description: settings.brand.tagline,
    icons: settings.brand.logo_url ? { icon: assetUrl(settings.brand.logo_url) } : undefined,
  };
}

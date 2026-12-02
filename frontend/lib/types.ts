export type Settings = {
  brand: {
    name: string;
    short_name: string;
    tagline: string;
    logo_url: string;
    footer_scripture: { text: string; reference: string };
  };
  theme: {
    primary: string;
    primary_dark: string;
    accent: string;
    accent_soft: string;
    paper: string;
    ink: string;
  };
  hero: {
    image: string;
    kicker: string;
    title: string;
    subtitle: string;
    primary_label: string;
    primary_href: string;
    secondary_label: string;
    secondary_href: string;
  };
  contact: {
    email: string;
    phone: string;
    address: string;
    service_times: string[];
  };
  social: { youtube: string; facebook: string; instagram: string };
  bible: { translation_name: string; translation_short: string; note: string };
  welcome: { enabled: boolean; new_text: string; returning_text: string };
  announcement: { enabled: boolean; text: string; href: string };
  footer: { blurb: string; copyright: string };
};

export type PageSummary = {
  slug: string;
  title: string;
  nav_label: string | null;
  nav_order: number;
  summary: string | null;
};

export type BlockData = Record<string, any>;

export type Block = {
  id: number;
  position: number;
  type: string;
  data: BlockData;
};

export type PageDetail = {
  id: number;
  slug: string;
  title: string;
  nav_label: string | null;
  summary: string | null;
  hero_kicker: string | null;
  hero_title: string | null;
  hero_subtitle: string | null;
  hero_image: string | null;
  show_in_nav: number;
  nav_order: number;
  status: string;
  seo_title: string | null;
  seo_description: string | null;
  blocks: Block[];
};

export type Book = {
  id: number;
  name: string;
  slug: string;
  abbrev: string | null;
  testament: "OT" | "NT";
  position: number;
  chapter_count: number;
};

export type Verse = { verse: number; text: string };

export type ChapterLink = { book: string; chapter: number; label: string };

export type ChapterPayload = {
  book: Book;
  chapter: number;
  verses: Verse[];
  prev: ChapterLink | null;
  next: ChapterLink | null;
  translation: { translation_name: string; translation_short: string; note: string };
};

export type DailyVerse = {
  reference: string;
  text: string;
  note: string;
  date: string;
  index: number;
  count: number;
  context?: { book: string; book_slug: string; chapter: number; verse?: number } | null;
};

export type SearchHit = {
  book: string;
  book_slug: string;
  chapter: number;
  verse: number;
  text: string;
  reference: string;
};

export type SearchResults = {
  query: string;
  total: number;
  results: SearchHit[];
};

export type Media = {
  id: number;
  filename: string;
  original_name: string | null;
  url: string;
  alt: string;
  mime: string | null;
  width: number | null;
  height: number | null;
  size: number | null;
  created_at: string;
};

export type DailyEntry = {
  id: number;
  reference: string;
  text: string;
  note: string | null;
  active: number;
  position: number;
  created_at: string;
};

export type AdminPageRow = PageDetail & { block_count: number; created_at: string; updated_at: string };

export type AdminUser = { id: number; email: string; name: string; role: string };

export type AdminStats = {
  pages: number;
  published_pages: number;
  blocks: number;
  media: number;
  daily_verses: number;
  events: number;
  videos: number;
  members: number;
  community_posts: number;
  verses: number;
  recent_pages: Array<{ id: number; slug: string; title: string; status: string; updated_at: string }>;
};

export type AdminVideo = {
  id: number;
  title: string;
  slug: string;
  description: string;
  summary: string;
  body: string;
  url: string;
  speaker: string;
  category: string;
  published: number;
  created_at: string;
  updated_at: string | null;
};

export type AdminCourseLesson = {
  id: number;
  course_id: number;
  title: string;
  description: string;
  url: string;
  position: number;
  created_at: string;
};

export type AdminCourse = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  body: string;
  level: string;
  published: number;
  position: number;
  created_at: string;
  updated_at: string | null;
  lessons: AdminCourseLesson[];
};

export type EventKind = "in_person" | "digital";

export type GatheringEvent = {
  id: number;
  title: string;
  kind: EventKind;
  kind_label: string;
  description: string;
  location: string;
  url: string;
  recurrence: "once" | "weekly";
  starts_at: string;
  ends_at: string | null;
  date: string;
  date_label: string;
  time: string;
  end_time: string | null;
  hebrew_label: string;
};

export type CalendarDay = {
  date: string;
  weekday: number;
  weekday_label: string;
  hebrew_year: number;
  hebrew_month: number;
  hebrew_month_name: string;
  hebrew_day: number;
  hebrew_label: string;
  feast: string | null;
  is_today: boolean;
};

export type CalendarPayload = {
  start: string;
  end: string;
  hebrew_label: string;
  days: CalendarDay[];
  hebrew_months: Array<{ year: number; month: number; name: string; label: string }>;
  feasts: CalendarDay[];
};

export type AdminEvent = {
  id: number;
  title: string;
  kind: EventKind;
  description: string;
  location: string;
  url: string;
  starts_at: string;
  ends_at: string | null;
  recurrence: "once" | "weekly";
  published: number;
  created_at: string;
  updated_at: string;
};

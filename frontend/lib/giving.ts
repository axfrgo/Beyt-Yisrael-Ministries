import { communityRequest } from "./communityRequest";

export type CampaignKind = "project" | "fundraiser" | "offering";

export type Campaign = {
  id: number;
  slug: string;
  title: string;
  kind: CampaignKind;
  summary: string;
  body: string;
  goal_cents: number;
  raised_cents: number;
  percent: number | null;
  currency: string;
  closes_on: string;
  supporters: number;
};

export type Idea = {
  id: number;
  title: string;
  body: string;
  status: string;
  created_at: string;
  author: string;
};

export const KIND_LABELS: Record<string, string> = {
  project: "Community project",
  fundraiser: "Fundraiser",
  offering: "Offering",
};

export function money(cents: number): string {
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  });
}

export function dayLabel(value: string): string {
  if (!value) return "";
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
}

export const givingApi = {
  campaigns() {
    return communityRequest<{ campaigns: Campaign[] }>("/campaigns");
  },
  pledge(
    slug: string,
    payload: { name: string; email: string; amount: number; note: string; website: string },
  ) {
    return communityRequest<{ pledge: unknown; campaign: Campaign }>(`/campaigns/${slug}/pledges`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  checkout(
    slug: string,
    payload: { name: string; email: string; amount: number; note: string; website: string },
  ) {
    return communityRequest<{ url: string; pledge_id: number }>(`/campaigns/${slug}/checkout`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  paymentStatus() {
    return communityRequest<{ stripe: boolean; paypal: boolean }>("/payments/status");
  },
  ideas() {
    return communityRequest<{ ideas: Idea[] }>("/ideas");
  },
  submitIdea(payload: { title: string; body: string; name: string; email: string; website: string }) {
    return communityRequest<{ idea: Idea }>("/ideas", { method: "POST", body: JSON.stringify(payload) });
  },
};

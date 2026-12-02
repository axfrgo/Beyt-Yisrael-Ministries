import { communityRequest } from "./communityRequest";

export type ListingKind = "product" | "service";

export type MarketListing = {
  id: number;
  title: string;
  description: string;
  kind: ListingKind;
  category: string;
  price_cents: number;
  unit: string;
  status: string;
  created_at: string;
  seller: {
    display_name: string;
    username: string;
    location: string;
    contact: string;
    approved: boolean;
  };
};

export type MarketSeller = {
  display_name: string;
  username: string;
  bio: string;
  looking_for: string;
  location: string;
  contact: string;
};

export type SellerProfile = {
  id: number;
  display_name: string;
  bio: string;
  looking_for: string;
  location: string;
  contact: string;
  approved: boolean;
  username: string;
  listings: MarketListing[];
};

export function price(cents: number): string {
  if (!cents) return "Ask";
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  });
}

export const marketApi = {
  listings() {
    return communityRequest<{ listings: MarketListing[]; sellers: MarketSeller[]; signed_in: boolean }>("/market");
  },
  me() {
    return communityRequest<{ seller: SellerProfile | null }>("/market/me");
  },
  saveProfile(payload: {
    display_name: string;
    bio: string;
    looking_for: string;
    location: string;
    contact: string;
  }) {
    return communityRequest<{ seller: SellerProfile }>("/market/profile", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  createListing(payload: {
    title: string;
    description: string;
    kind: ListingKind;
    category: string;
    price: number;
    unit: string;
    status: string;
  }) {
    return communityRequest<{ listing: MarketListing; seller: SellerProfile }>("/market/listings", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateListing(
    id: number,
    payload: {
      title: string;
      description: string;
      kind: ListingKind;
      category: string;
      price: number;
      unit: string;
      status: string;
    },
  ) {
    return communityRequest<{ seller: SellerProfile }>(`/market/listings/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  deleteListing(id: number) {
    return communityRequest<{ ok: boolean }>(`/market/listings/${id}`, { method: "DELETE" });
  },
};

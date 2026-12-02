"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import PageHero from "@/components/PageHero";
import { communityApi } from "@/lib/community";
import { marketApi, price, type ListingKind, type MarketListing, type SellerProfile } from "@/lib/market";

type Draft = {
  title: string;
  description: string;
  kind: ListingKind;
  category: string;
  price: string;
  unit: string;
};

const EMPTY_DRAFT: Draft = {
  title: "",
  description: "",
  kind: "product",
  category: "",
  price: "",
  unit: "",
};

function draftFrom(listing: MarketListing): Draft {
  return {
    title: listing.title,
    description: listing.description,
    kind: listing.kind,
    category: listing.category,
    price: listing.price_cents ? String(listing.price_cents / 100) : "",
    unit: listing.unit,
  };
}

export default function MarketAccountPage() {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [memberName, setMemberName] = useState("");
  const [seller, setSeller] = useState<SellerProfile | null>(null);
  const [profile, setProfile] = useState({
    display_name: "",
    bio: "",
    looking_for: "",
    location: "",
    contact: "",
  });
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let signedInName = "";
    communityApi
      .me()
      .then((data) => {
        signedInName = data.member.name;
        setSignedIn(true);
        setMemberName(data.member.name);
        return marketApi.me();
      })
      .then((data) => {
        const found = data?.seller || null;
        setSeller(found);
        setProfile(
          found
            ? {
                display_name: found.display_name,
                bio: found.bio,
                looking_for: found.looking_for,
                location: found.location,
                contact: found.contact,
              }
            : { display_name: signedInName, bio: "", looking_for: "", location: "", contact: "" },
        );
      })
      .catch(() => setSignedIn(false))
      .finally(() => setLoading(false));
  }, []);

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const data = await marketApi.saveProfile(profile);
      setSeller(data.seller);
      setSaved(data.seller.approved ? "Profile saved." : "Profile sent. The elders review it before your listings appear.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the profile.");
    } finally {
      setBusy(false);
    }
  };

  const submitListing = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const payload = {
      ...draft,
      price: Number(draft.price) || 0,
      status: "active",
    };
    try {
      const data = editing
        ? await marketApi.updateListing(editing, payload)
        : await marketApi.createListing(payload);
      setSeller(data.seller);
      setDraft(EMPTY_DRAFT);
      setEditing(null);
      setSaved(editing ? "Listing updated." : "Listing added to the market.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the listing.");
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (listing: MarketListing, status: string) => {
    setBusy(true);
    try {
      const data = await marketApi.updateListing(listing.id, {
        title: listing.title,
        description: listing.description,
        kind: listing.kind,
        category: listing.category,
        price: listing.price_cents / 100,
        unit: listing.unit,
        status,
      });
      setSeller(data.seller);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the listing.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (listing: MarketListing) => {
    if (!window.confirm(`Remove ${listing.title}?`)) return;
    setBusy(true);
    try {
      await marketApi.deleteListing(listing.id);
      setSeller((current) =>
        current ? { ...current, listings: current.listings.filter((item) => item.id !== listing.id) } : current,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove the listing.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHero
        kicker="Community market"
        title="Your stall in the house"
        subtitle="Open a profile, say what you make and what you are looking for, and list your products and services. A member of the ministry approves every seller before listings go public."
      />

      <section className="container-page py-10 sm:py-12">
        {loading ? <p className="text-sm text-ink/50">Opening your profile…</p> : null}

        {!loading && !signedIn ? (
          <div className="mx-auto max-w-lg border border-ink/10 bg-white p-7 text-center shadow-card">
            <h2 className="font-display text-2xl font-semibold text-midnight">Sign in first</h2>
            <p className="mt-2 text-sm text-ink/60">
              The market is for members of the community, so every seller is known.
            </p>
            <Link href="/community/join" className="btn-dark mt-5 inline-flex px-5 py-3">
              Sign in or create an account
            </Link>
          </div>
        ) : null}

        {signedIn ? (
          <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
            <form onSubmit={saveProfile} className="h-fit border border-ink/10 bg-white p-6 shadow-card">
              <p className="eyebrow">Seller profile</p>
              <h2 className="mt-2 font-display text-2xl font-semibold text-midnight">
                {seller ? "Your market details" : "Open your stall"}
              </h2>
              {seller ? (
                <p
                  className={
                    seller.approved
                      ? "mt-2 inline-block border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-700"
                      : "mt-2 inline-block border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-700"
                  }
                >
                  {seller.approved ? "Approved seller" : "Waiting for approval"}
                </p>
              ) : (
                <p className="mt-2 text-[13px] leading-relaxed text-ink/55">
                  You are signing in as {memberName}. Your profile is public once approved.
                </p>
              )}

              <div className="mt-5 space-y-4">
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/45">Display name</span>
                  <input
                    required
                    value={profile.display_name}
                    onChange={(event) => setProfile({ ...profile, display_name: event.target.value })}
                    className="mt-1.5 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-gold"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/45">What you make or do</span>
                  <textarea
                    rows={3}
                    value={profile.bio}
                    onChange={(event) => setProfile({ ...profile, bio: event.target.value })}
                    className="mt-1.5 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-gold"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/45">What you are looking for</span>
                  <textarea
                    rows={2}
                    value={profile.looking_for}
                    onChange={(event) => setProfile({ ...profile, looking_for: event.target.value })}
                    className="mt-1.5 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-gold"
                  />
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/45">Town or area</span>
                    <input
                      value={profile.location}
                      onChange={(event) => setProfile({ ...profile, location: event.target.value })}
                      className="mt-1.5 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-gold"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/45">Contact, shown to members</span>
                    <input
                      value={profile.contact}
                      onChange={(event) => setProfile({ ...profile, contact: event.target.value })}
                      placeholder="Email or phone"
                      className="mt-1.5 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-gold"
                    />
                  </label>
                </div>
                <button type="submit" disabled={busy} className="btn-dark w-full py-3">
                  {seller ? "Save profile" : "Send for approval"}
                </button>
              </div>
            </form>

            <div className="space-y-6">
              {saved ? (
                <p className="border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{saved}</p>
              ) : null}
              {error ? (
                <p className="border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
              ) : null}

              <form onSubmit={submitListing} className="border border-ink/10 bg-white p-6 shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="eyebrow">{editing ? "Edit listing" : "New listing"}</p>
                    <h2 className="mt-2 font-display text-xl font-semibold text-midnight">
                      {editing ? "Fix the details" : "Put something in the market"}
                    </h2>
                  </div>
                  {editing ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(null);
                        setDraft(EMPTY_DRAFT);
                      }}
                      className="text-xs text-ink/50 hover:underline"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>

                {!seller ? (
                  <p className="mt-4 text-sm text-ink/55">Open your seller profile first.</p>
                ) : !seller.approved ? (
                  <p className="mt-4 text-sm text-ink/55">
                    Your profile is waiting for approval. Listings can be added once the elders approve you.
                  </p>
                ) : (
                  <>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <label className="block sm:col-span-2">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/45">Title</span>
                        <input
                          required
                          minLength={3}
                          value={draft.title}
                          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                          className="mt-1.5 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-gold"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/45">Product or service</span>
                        <select
                          value={draft.kind}
                          onChange={(event) => setDraft({ ...draft, kind: event.target.value as ListingKind })}
                          className="mt-1.5 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-gold"
                        >
                          <option value="product">Product</option>
                          <option value="service">Service</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/45">Price in dollars, 0 for Ask</span>
                        <input
                          inputMode="decimal"
                          value={draft.price}
                          onChange={(event) => setDraft({ ...draft, price: event.target.value })}
                          className="mt-1.5 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-gold"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/45">Category</span>
                        <input
                          value={draft.category}
                          onChange={(event) => setDraft({ ...draft, category: event.target.value })}
                          placeholder="Bread, repairs, tutoring"
                          className="mt-1.5 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-gold"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/45">Unit, optional</span>
                        <input
                          value={draft.unit}
                          onChange={(event) => setDraft({ ...draft, unit: event.target.value })}
                          placeholder="loaf, hour, visit"
                          className="mt-1.5 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-gold"
                        />
                      </label>
                      <label className="block sm:col-span-2">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/45">Description</span>
                        <textarea
                          rows={3}
                          value={draft.description}
                          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                          className="mt-1.5 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-gold"
                        />
                      </label>
                    </div>
                    <button type="submit" disabled={busy} className="btn-dark mt-4 w-full py-3">
                      {editing ? "Save listing" : "Add listing"}
                    </button>
                  </>
                )}
              </form>

              <div className="border border-ink/10 bg-white p-6 shadow-card">
                <h2 className="font-display text-xl font-semibold text-midnight">Your listings</h2>
                {!seller || seller.listings.length === 0 ? (
                  <p className="mt-3 text-sm text-ink/55">Nothing listed yet.</p>
                ) : (
                  <ul className="mt-4 divide-y divide-ink/10">
                    {seller.listings.map((listing) => (
                      <li key={listing.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                        <div>
                          <p className="font-medium text-midnight">{listing.title}</p>
                          <p className="text-xs text-ink/45">
                            {price(listing.price_cents)}
                            {listing.unit ? ` / ${listing.unit}` : ""} · {listing.status}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(listing.id);
                              setDraft(draftFrom(listing));
                              setSaved(null);
                            }}
                            className="font-semibold text-gold hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatus(listing, listing.status === "sold" ? "active" : "sold")}
                            disabled={busy}
                            className="text-ink/55 hover:underline"
                          >
                            {listing.status === "sold" ? "Relist" : "Mark sold"}
                          </button>
                          <button
                            type="button"
                            onClick={() => remove(listing)}
                            disabled={busy}
                            className="text-red-500 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </>
  );
}

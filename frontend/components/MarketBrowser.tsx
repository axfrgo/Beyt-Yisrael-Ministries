"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { communityApi } from "@/lib/community";
import { marketApi, price, type MarketListing, type MarketSeller } from "@/lib/market";

const KINDS = [
  { value: "all", label: "Everything" },
  { value: "product", label: "Products" },
  { value: "service", label: "Services" },
];

export default function MarketBrowser() {
  const [listings, setListings] = useState<MarketListing[] | null>(null);
  const [sellers, setSellers] = useState<MarketSeller[]>([]);
  const [signedIn, setSignedIn] = useState(false);
  const [verified, setVerified] = useState(false);
  const [kind, setKind] = useState("all");
  const [term, setTerm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  useEffect(() => {
    marketApi
      .listings()
      .then((data) => {
        setListings(data.listings);
        setSellers(data.sellers);
        setSignedIn(data.signed_in);
        setVerified(data.viewer_verified);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not open the market."));
  }, []);

  const resend = async () => {
    setResendBusy(true);
    setResendMessage(null);
    try {
      const result = await communityApi.resendVerification();
      setResendMessage(
        result.already_verified
          ? "Your email is already verified. Refresh the page to see the contacts."
          : result.sent
            ? "A new verification link has been sent. Check your inbox."
            : "The email could not be sent just now. Please try again later.",
      );
    } catch (err) {
      setResendMessage(err instanceof Error ? err.message : "Could not send the verification email.");
    } finally {
      setResendBusy(false);
    }
  };

  const visible = useMemo(() => {
    const needle = term.trim().toLowerCase();
    return (listings || []).filter((listing) => {
      if (kind !== "all" && listing.kind !== kind) return false;
      if (!needle) return true;
      return `${listing.title} ${listing.description} ${listing.category} ${listing.seller.display_name}`
        .toLowerCase()
        .includes(needle);
    });
  }, [kind, listings, term]);

  return (
    <section className="container-page py-8 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border border-ink/10 bg-white p-5 shadow-card">
        <div>
          <p className="font-display text-lg font-semibold text-midnight">Have something to sell?</p>
          <p className="mt-1 text-sm text-ink/55">
            Sign in, choose a monthly gift of $3 to $5 or a 5% share of sales, and the elders approve
            your profile before listings appear.
          </p>
        </div>
        <Link href="/market/account" className="btn-dark px-5 py-3">
          Open your market profile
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
          placeholder="Search the market"
          className="ml-0 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-gold sm:ml-auto sm:max-w-xs"
        />
      </div>

      {error ? (
        <p className="mt-6 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      ) : null}

      {signedIn && !verified ? (
        <div className="mt-6 border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          <p className="font-semibold">Verify your email to see seller contacts.</p>
          <p className="mt-1 text-[13px] leading-relaxed">
            Anyone can create an account, so contact details are only released after the address is
            confirmed. The rest of the market stays open to you.
          </p>
          <button
            type="button"
            onClick={resend}
            disabled={resendBusy}
            className="mt-3 min-h-10 border border-amber-300 bg-white px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-900 transition hover:border-amber-500 disabled:opacity-60"
          >
            {resendBusy ? "Sending…" : "Resend verification email"}
          </button>
          {resendMessage ? <p className="mt-2 text-[13px]">{resendMessage}</p> : null}
        </div>
      ) : null}

      {sellers.length > 0 ? (
        <div className="mt-8">
          <h2 className="font-display text-xl font-semibold text-midnight">Who is trading</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sellers.map((seller) => (
              <div key={seller.username} className="border border-ink/10 bg-white p-5">
                <p className="font-display text-lg font-semibold text-midnight">{seller.display_name}</p>
                <p className="text-[11px] uppercase tracking-[0.14em] text-ink/40">
                  @{seller.username}
                  {seller.location ? ` · ${seller.location}` : ""}
                </p>
                {seller.bio ? <p className="mt-2 text-sm leading-relaxed text-ink/65">{seller.bio}</p> : null}
                {seller.looking_for ? (
                  <p className="mt-2 text-[13px] text-ink/55">
                    <span className="font-semibold text-gold">Looking for:</span> {seller.looking_for}
                  </p>
                ) : null}
                {seller.contact ? (
                  <p className="mt-2 break-words text-[13px] text-ink/65">{seller.contact}</p>
                ) : signedIn ? (
                  <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-700">
                    Verify your email to see the contact
                  </p>
                ) : (
                  <Link
                    href="/community/join"
                    className="mt-2 inline-block text-[11px] font-semibold uppercase tracking-[0.14em] text-gold hover:underline"
                  >
                    Sign in to see the contact
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {listings === null ? (
        <p className="mt-8 text-sm text-ink/50">Opening the stalls…</p>
      ) : visible.length === 0 ? (
        <p className="mt-8 border border-dashed border-ink/15 px-6 py-10 text-center text-sm text-ink/55">
          Nothing here yet. The first listing will appear once a seller is approved.
        </p>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((listing) => (
            <article key={listing.id} className="flex flex-col border border-ink/10 bg-white p-6 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <p className="eyebrow">{listing.kind === "service" ? "Service" : "Product"}</p>
                <p className="font-display text-lg font-semibold text-midnight">
                  {price(listing.price_cents)}
                  {listing.unit ? <span className="text-xs font-normal text-ink/45"> / {listing.unit}</span> : null}
                </p>
              </div>
              <h2 className="mt-3 font-display text-xl font-semibold text-midnight">{listing.title}</h2>
              {listing.description ? (
                <p className="mt-2 text-sm leading-relaxed text-ink/65">{listing.description}</p>
              ) : null}
              {listing.category ? (
                <p className="mt-3 text-[10.5px] uppercase tracking-[0.14em] text-gold">{listing.category}</p>
              ) : null}
              <div className="mt-auto border-t border-ink/10 pt-4">
                <p className="text-sm font-semibold text-midnight">{listing.seller.display_name}</p>
                <p className="text-[11px] uppercase tracking-[0.14em] text-ink/40">
                  @{listing.seller.username}
                  {listing.seller.location ? ` · ${listing.seller.location}` : ""}
                </p>
                {listing.seller.contact ? (
                  <p className="mt-2 break-words text-[13px] text-ink/65">{listing.seller.contact}</p>
                ) : signedIn ? (
                  <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-700">
                    Verify your email to see the contact
                  </p>
                ) : (
                  <Link
                    href="/community/join"
                    className="mt-2 inline-block text-[11px] font-semibold uppercase tracking-[0.14em] text-gold hover:underline"
                  >
                    Sign in to see the contact
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {listings && listings.length > 0 ? (
        <p className="mt-6 text-xs text-ink/45">
          {signedIn && !verified
            ? "Contacts stay hidden until your email is verified, so the house knows who is trading."
            : !signedIn
              ? "Contacts are hidden until you sign in and verify your email."
              : "Contacts are shown to verified members of the community."}
        </p>
      ) : null}
    </section>
  );
}

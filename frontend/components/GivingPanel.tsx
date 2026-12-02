"use client";

import { useEffect, useState, type FormEvent } from "react";
import { KIND_LABELS, dayLabel, givingApi, money, type Campaign } from "@/lib/giving";

const PRESETS = [18, 36, 54, 100];

export default function GivingPanel({
  initialCampaigns = [],
  initialFund = "",
  initialPaid = false,
  initialCancelled = false,
}: {
  initialCampaigns?: Campaign[];
  initialFund?: string;
  initialPaid?: boolean;
  initialCancelled?: boolean;
}) {
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(
    initialCampaigns.length ? initialCampaigns : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [slug, setSlug] = useState(
    (initialFund && initialCampaigns.some((campaign) => campaign.slug === initialFund)
      ? initialFund
      : initialCampaigns[0]?.slug) || "",
  );
  const [amount, setAmount] = useState("36");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [website, setWebsite] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [cardReady, setCardReady] = useState<boolean | null>(null);
  const [notice, setNotice] = useState<string | null>(
    initialPaid
      ? "Your card checkout was completed. Stripe is confirming the gift, and it will show as received once the payment notice arrives."
      : initialCancelled
        ? "The card checkout was cancelled. Nothing was charged."
        : null,
  );

  useEffect(() => {
    givingApi
      .paymentStatus()
      .then((status) => setCardReady(status.stripe))
      .catch(() => setCardReady(false));
  }, []);

  useEffect(() => {
    if (initialCampaigns.length) return;
    let active = true;
    givingApi
      .campaigns()
      .then((data) => {
        if (!active) return;
        setCampaigns(data.campaigns);
        setSlug(
          (current) =>
            current ||
            (initialFund && data.campaigns.some((campaign) => campaign.slug === initialFund)
              ? initialFund
              : data.campaigns[0]?.slug) ||
            "",
        );
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load the funds.");
      });
    return () => {
      active = false;
    };
  }, [initialCampaigns, initialFund]);

  const chosen = campaigns?.find((campaign) => campaign.slug === slug) || null;

  const recordPledge = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!slug || sending) return;
    const gift = Number(amount);
    if (!Number.isFinite(gift) || gift < 1) {
      setError("Enter an amount of at least 1.");
      return;
    }
    setSending(true);
    setError(null);
    setDone(null);
    try {
      const result = await givingApi.pledge(slug, { name, email, amount: gift, note, website });
      setCampaigns((current) =>
        current ? current.map((item) => (item.slug === slug ? result.campaign : item)) : current,
      );
      setDone(
        `Thank you, ${name.trim()}. Your pledge of ${money(Math.round(gift * 100))} to ${
          result.campaign.title
        } is recorded. The ministry will confirm how to send it and mark it received.`,
      );
      setAmount("36");
      setNote("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record the pledge.");
    } finally {
      setSending(false);
    }
  };

  const payByCard = async (event: FormEvent) => {
    event.preventDefault();
    if (!slug || sending) return;
    const gift = Number(amount);
    if (!name.trim()) {
      setError("Enter your name before opening card checkout.");
      return;
    }
    if (!Number.isFinite(gift) || gift < 1) {
      setError("Enter an amount of at least 1.");
      return;
    }
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const result = await givingApi.checkout(slug, {
        name: name.trim(),
        email: email.trim(),
        amount: gift,
        note,
        website,
      });
      if (!result.url) throw new Error("Card checkout is not available just now.");
      window.location.assign(result.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open card checkout.");
      setSending(false);
    }
  };

  return (
    <section className="container-page py-12 sm:py-16">
      {notice ? (
        <p className="mb-6 border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="mb-6 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      ) : null}
      {done ? (
        <p className="mb-6 border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {done}
        </p>
      ) : null}

      {campaigns === null ? (
        <p className="text-sm text-ink/50">Opening the funds…</p>
      ) : campaigns.length === 0 ? (
        <p className="text-sm text-ink/60">No fund is open just now. Check back soon.</p>
      ) : (
        <div className="grid gap-10 lg:grid-cols-[1.6fr_1fr]">
          <div className="grid gap-5 sm:grid-cols-2">
            {campaigns.map((campaign) => (
              <article key={campaign.id} className="flex flex-col border border-ink/10 bg-white p-6 shadow-card">
                <p className="eyebrow">{KIND_LABELS[campaign.kind] || "Fund"}</p>
                <h2 className="mt-3 font-display text-xl font-semibold text-midnight">{campaign.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink/65">{campaign.summary}</p>
                {campaign.body ? (
                  <p className="mt-3 text-[13px] leading-relaxed text-ink/50">{campaign.body}</p>
                ) : null}

                <div className="mt-auto pt-5">
                  {campaign.goal_cents > 0 ? (
                    <>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-ink/10">
                        <div
                          className="h-full rounded-full bg-gold"
                          style={{ width: `${campaign.percent ?? 0}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-baseline justify-between text-xs text-ink/55">
                        <span className="font-semibold text-midnight">{money(campaign.raised_cents)}</span>
                        <span>of {money(campaign.goal_cents)}</span>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-ink/55">
                      <span className="font-semibold text-midnight">{money(campaign.raised_cents)}</span>{" "}
                      given so far
                    </p>
                  )}
                  <p className="mt-2 text-[11px] uppercase tracking-[0.14em] text-ink/40">
                    {campaign.supporters} {campaign.supporters === 1 ? "gift" : "gifts"} recorded
                    {campaign.closes_on ? ` · closes ${dayLabel(campaign.closes_on)}` : ""}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSlug(campaign.slug);
                      setDone(null);
                      document.getElementById("give-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}
                    className="mt-4 inline-flex min-h-10 items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-gold hover:underline"
                  >
                    Give to this fund <span aria-hidden="true">→</span>
                  </button>
                </div>
              </article>
            ))}
          </div>

          <form
            id="give-form"
            onSubmit={payByCard}
            className="h-fit border border-ink/10 bg-midnight p-6 text-parchment shadow-soft lg:sticky lg:top-24"
          >
            <p className="eyebrow text-gold-soft">Give</p>
            <h2 className="mt-3 font-display text-2xl font-semibold">Bring your offering</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-parchment/60">
              Every gift is recorded as a pledge. The ministry confirms how to send it, by card, bank
              or in person, and marks it received.
            </p>

            <div className="mt-5 space-y-4">
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-parchment/50">
                  Fund
                </span>
                <select
                  value={slug}
                  onChange={(event) => setSlug(event.target.value)}
                  className="mt-1.5 w-full border border-parchment/20 bg-midnight-deep px-3 py-2.5 text-sm text-parchment outline-none focus:border-gold"
                >
                  {campaigns.map((campaign) => (
                    <option key={campaign.id} value={campaign.slug}>
                      {campaign.title}
                    </option>
                  ))}
                </select>
              </label>

              <div>
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-parchment/50">
                  Amount
                </span>
                <div className="mt-1.5 grid grid-cols-4 gap-2">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmount(String(preset))}
                      className={
                        Number(amount) === preset
                          ? "border border-gold bg-gold/15 py-2 text-sm font-semibold text-gold-soft"
                          : "border border-parchment/15 py-2 text-sm text-parchment/70 hover:border-gold/60"
                      }
                    >
                      ${preset}
                    </button>
                  ))}
                </div>
                <input
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  aria-label="Amount in dollars"
                  className="mt-2 w-full border border-parchment/20 bg-midnight-deep px-3 py-2.5 text-sm text-parchment outline-none focus:border-gold"
                />
              </div>

              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-parchment/50">
                  Your name
                </span>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  className="mt-1.5 w-full border border-parchment/20 bg-midnight-deep px-3 py-2.5 text-sm text-parchment outline-none focus:border-gold"
                />
              </label>

              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-parchment/50">
                  Email, optional
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="mt-1.5 w-full border border-parchment/20 bg-midnight-deep px-3 py-2.5 text-sm text-parchment outline-none focus:border-gold"
                />
              </label>

              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-parchment/50">
                  Note, optional
                </span>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  className="mt-1.5 w-full border border-parchment/20 bg-midnight-deep px-3 py-2.5 text-sm text-parchment outline-none focus:border-gold"
                />
              </label>

              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
                className="hidden"
              />
              <button
                type="submit"
                disabled={sending || !chosen || cardReady !== true}
                className="w-full bg-gold px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-midnight-deep transition hover:bg-gold-soft disabled:opacity-60"
              >
                {sending ? "Opening secure checkout…" : "Give securely by card"}
              </button>
              <button
                type="button"
                onClick={() => recordPledge()}
                disabled={sending || !chosen}
                className="w-full border border-parchment/20 px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-parchment/70 transition hover:border-gold disabled:opacity-60"
              >
                {sending ? "Recording…" : "Record a pledge instead"}
              </button>
              <p className="text-[11px] leading-relaxed text-parchment/40">
                {cardReady === false
                  ? "Card giving is not open yet. Record a pledge and the ministry will follow up."
                  : "Card gifts use Stripe. A pledge records a gift you will send another way."}
              </p>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

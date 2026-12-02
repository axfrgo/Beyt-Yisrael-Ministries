"use client";

import { useEffect, useState } from "react";
import { Notice, PageHeader, Spinner } from "@/components/admin/ui";
import { adminFetch } from "@/lib/adminApi";
import { price } from "@/lib/market";

type AdminSeller = {
  id: number;
  member_id: number;
  display_name: string;
  bio: string;
  looking_for: string;
  location: string;
  contact: string;
  approved: number;
  fee_plan: "monthly" | "royalty";
  monthly_amount_cents: number;
  fee_status: string;
  fee_paid_through: string;
  fees_due_cents: number;
  created_at: string;
  username: string;
  email: string;
  active_listings: number;
};

type AdminFee = {
  id: number;
  seller_id: number;
  kind: "monthly" | "royalty";
  period: string;
  amount_cents: number;
  sale_amount_cents: number;
  status: string;
  note: string;
  created_at: string;
  paid_at: string | null;
  display_name: string;
  username: string;
  email: string;
};

type AdminListing = {
  id: number;
  title: string;
  description: string;
  kind: string;
  category: string;
  price_cents: number;
  unit: string;
  status: string;
  created_at: string;
  display_name: string;
  username: string;
};

export default function AdminMarketPage() {
  const [sellers, setSellers] = useState<AdminSeller[] | null>(null);
  const [listings, setListings] = useState<AdminListing[]>([]);
  const [fees, setFees] = useState<AdminFee[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [people, goods, charges] = await Promise.all([
        adminFetch<AdminSeller[]>("/market/sellers"),
        adminFetch<AdminListing[]>("/market/listings"),
        adminFetch<AdminFee[]>("/market/fees"),
      ]);
      setSellers(people);
      setListings(goods);
      setFees(charges);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the market.");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const setApproval = async (seller: AdminSeller, approved: boolean) => {
    setBusy(true);
    try {
      await adminFetch(`/market/sellers/${seller.id}`, {
        method: "PATCH",
        body: JSON.stringify({ approved }),
      });
      await load();
      setSaved(`${seller.display_name} ${approved ? "approved" : "suspended"}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the approval.");
    } finally {
      setBusy(false);
    }
  };

  const setFeeStatus = async (fee: AdminFee, status: string) => {
    setBusy(true);
    try {
      await adminFetch(`/market/fees/${fee.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await load();
      setSaved(`${fee.display_name}'s ${fee.kind} fee marked ${status}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the fee.");
    } finally {
      setBusy(false);
    }
  };

  const addMonthlyFee = async (seller: AdminSeller) => {
    setBusy(true);
    try {
      await adminFetch(`/market/sellers/${seller.id}/monthly-fee`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      await load();
      setSaved(`This month's market support was added for ${seller.display_name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the monthly fee.");
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (listing: AdminListing, status: string) => {
    setBusy(true);
    try {
      await adminFetch(`/market/listings/${listing.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the listing.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (listing: AdminListing) => {
    if (!window.confirm(`Delete "${listing.title}"?`)) return;
    setBusy(true);
    try {
      await adminFetch(`/market/listings/${listing.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the listing.");
    } finally {
      setBusy(false);
    }
  };

  if (!sellers) {
    return (
      <div className="py-16">
        {error ? <Notice tone="error">{error}</Notice> : <Spinner label="Loading the market…" />}
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Community market"
        description="Approve the members who may sell, and keep an eye on what is listed."
      />

      <div className="space-y-6 pb-10">
        {error ? <Notice tone="error">{error}</Notice> : null}
        {saved ? <Notice tone="success">{saved}</Notice> : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="admin-card p-5">
            <p className="admin-label">Seller profiles</p>
            <p className="mt-1 font-display text-2xl font-semibold text-slate-900">{sellers.length}</p>
          </div>
          <div className="admin-card p-5">
            <p className="admin-label">Waiting for approval</p>
            <p className="mt-1 font-display text-2xl font-semibold text-slate-900">
              {sellers.filter((seller) => !seller.approved).length}
            </p>
          </div>
          <div className="admin-card p-5">
            <p className="admin-label">Listings</p>
            <p className="mt-1 font-display text-2xl font-semibold text-slate-900">{listings.length}</p>
          </div>
        </div>

        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Sellers</h2>
          {sellers.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No member has opened a market profile yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {sellers.map((seller) => (
                <li key={seller.id} className="flex flex-wrap items-start justify-between gap-3 border border-slate-200 p-4">
                  <div>
                    <p className="font-medium text-slate-900">
                      {seller.display_name} <span className="text-xs text-slate-400">@{seller.username}</span>
                    </p>
                    <p className="text-xs text-slate-400">
                      {seller.email}
                      {seller.location ? ` · ${seller.location}` : ""} · {seller.active_listings} active listings
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {seller.fee_plan === "monthly"
                        ? `Monthly $${(seller.monthly_amount_cents / 100).toFixed(2)} · ${seller.fee_status}`
                        : "5% of each sale"}
                      {seller.fee_paid_through ? ` · paid through ${seller.fee_paid_through}` : ""}
                      {seller.fees_due_cents ? ` · ${price(seller.fees_due_cents)} due` : ""}
                    </p>
                    {seller.bio ? <p className="mt-1 text-sm text-slate-600">{seller.bio}</p> : null}
                    {seller.looking_for ? (
                      <p className="mt-1 text-xs text-slate-500">Looking for: {seller.looking_for}</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={
                        seller.approved
                          ? "text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-600"
                          : "text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-600"
                      }
                    >
                      {seller.approved ? "Approved" : "Waiting"}
                    </span>
                    {seller.fee_plan === "monthly" ? (
                      <button
                        type="button"
                        onClick={() => addMonthlyFee(seller)}
                        disabled={busy}
                        className="admin-btn-quiet"
                      >
                        Add this month
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setApproval(seller, !seller.approved)}
                      disabled={busy}
                      className="admin-btn-quiet"
                    >
                      {seller.approved ? "Suspend" : "Approve"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Market support</h2>
          <p className="mt-1 text-sm text-slate-500">
            Monthly gifts of at least $1, or 5% of each recorded sale. Mark a gift paid only after it
            has actually been received.
          </p>
          {fees.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No market support has been recorded yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {fees.map((fee) => (
                <li
                  key={fee.id}
                  className="flex flex-wrap items-start justify-between gap-3 border border-slate-200 p-4"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {fee.display_name}{" "}
                      <span className="text-xs text-slate-400">@{fee.username}</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      {fee.kind === "monthly" ? `Monthly ${fee.period}` : "5% sale contribution"}
                      {fee.sale_amount_cents ? ` · sale ${price(fee.sale_amount_cents)}` : ""}
                      {fee.note ? ` · ${fee.note}` : ""}
                    </p>
                    <p className="text-xs text-slate-400">{fee.email}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm font-semibold text-slate-900">{price(fee.amount_cents)}</span>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                      {fee.status}
                    </span>
                    {fee.status !== "paid" ? (
                      <button
                        type="button"
                        onClick={() => setFeeStatus(fee, "paid")}
                        disabled={busy}
                        className="admin-btn-primary px-3 py-2 text-xs"
                      >
                        Mark paid
                      </button>
                    ) : null}
                    {fee.status !== "waived" ? (
                      <button
                        type="button"
                        onClick={() => setFeeStatus(fee, "waived")}
                        disabled={busy}
                        className="admin-btn-quiet px-3 py-2 text-xs"
                      >
                        Waive
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="admin-card p-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Listings</h2>
          {listings.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">Nothing is listed yet.</p>
          ) : (
            <>
            <div className="mt-4 space-y-2 md:hidden">
              {listings.map((listing) => (
                <div key={listing.id} className="rounded-md border border-slate-200 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">{listing.title}</p>
                      <p className="text-xs text-slate-400">
                        {listing.display_name} @{listing.username}
                        {listing.category ? ` · ${listing.category}` : ""}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold text-slate-900">{price(listing.price_cents)}</p>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <select
                      value={listing.status}
                      onChange={(event) => setStatus(listing, event.target.value)}
                      className="admin-input flex-1 py-2 text-xs"
                      aria-label={`Status for ${listing.title}`}
                    >
                      <option value="active">Active</option>
                      <option value="sold">Sold</option>
                      <option value="hidden">Hidden</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => remove(listing)}
                      disabled={busy}
                      className="admin-btn-quiet px-3 py-2 text-xs text-red-600"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
                  <tr>
                    <th className="py-2">Listing</th>
                    <th className="py-2">Seller</th>
                    <th className="py-2">Kind</th>
                    <th className="py-2">Price</th>
                    <th className="py-2">Status</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {listings.map((listing) => (
                    <tr key={listing.id} className="border-t border-slate-100">
                      <td className="py-3">
                        <p className="font-medium text-slate-900">{listing.title}</p>
                        {listing.category ? <p className="text-xs text-slate-400">{listing.category}</p> : null}
                      </td>
                      <td className="py-3 text-slate-600">
                        {listing.display_name}
                        <span className="block text-xs text-slate-400">@{listing.username}</span>
                      </td>
                      <td className="py-3 capitalize text-slate-600">{listing.kind}</td>
                      <td className="py-3 text-slate-600">{price(listing.price_cents)}</td>
                      <td className="py-3">
                        <select
                          value={listing.status}
                          onChange={(event) => setStatus(listing, event.target.value)}
                          className="admin-input py-1.5 text-xs"
                        >
                          <option value="active">Active</option>
                          <option value="sold">Sold</option>
                          <option value="hidden">Hidden</option>
                        </select>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => remove(listing)}
                          disabled={busy}
                          className="text-xs text-red-500 hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}

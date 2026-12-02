"use client";

import { useEffect, useState } from "react";
import { Field, Input, Notice, PageHeader, Spinner } from "@/components/admin/ui";
import { adminFetch, getMe } from "@/lib/adminApi";
import type { AdminUser } from "@/lib/types";

export default function AdminAccountPage() {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getMe()
      .then((data) => {
        setUser(data.user);
        setName(data.user.name);
        setEmail(data.user.email);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load your account."));
  }, []);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaved(null);

    if (newPassword && newPassword !== confirm) {
      setError("The new passwords do not match.");
      return;
    }
    if (newPassword && newPassword.length < 8) {
      setError("Use at least 8 characters for the new password.");
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, string> = { name, email };
      if (newPassword) {
        payload.current_password = currentPassword;
        payload.new_password = newPassword;
      }
      const data = await adminFetch<{ user: AdminUser }>("/me", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setUser(data.user);
      setCurrentPassword("");
      setNewPassword("");
      setConfirm("");
      setSaved("Your account details have been updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update your account.");
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return (
      <div className="py-16">{error ? <Notice tone="error">{error}</Notice> : <Spinner label="Loading your account…" />}</div>
    );
  }

  return (
    <>
      <PageHeader
        title="Account"
        description="Your sign-in details for the ministry administration panel."
      />

      <form onSubmit={save} className="max-w-2xl space-y-6">
        {error ? <Notice tone="error">{error}</Notice> : null}
        {saved ? <Notice tone="success">{saved}</Notice> : null}

        <section className="admin-card p-5">
          <h2 className="font-display text-lg font-semibold text-slate-900">Profile</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Display name">
              <Input value={name} onChange={(event) => setName(event.target.value)} required />
            </Field>
            <Field label="Email address">
              <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </Field>
          </div>
          <p className="mt-3 text-xs text-slate-400">Role: {user.role}</p>
        </section>

        <section className="admin-card p-5">
          <h2 className="font-display text-lg font-semibold text-slate-900">Change password</h2>
          <p className="mt-1 text-sm text-slate-500">Leave these blank to keep your current password.</p>
          <div className="mt-4 space-y-4">
            <Field label="Current password">
              <Input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="New password">
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </Field>
              <Field label="Confirm new password">
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                />
              </Field>
            </div>
          </div>
        </section>

        <div className="flex justify-end pb-6">
          <button type="submit" disabled={saving} className="admin-btn-primary">
            {saving ? "Saving…" : "Save account"}
          </button>
        </div>
      </form>
    </>
  );
}

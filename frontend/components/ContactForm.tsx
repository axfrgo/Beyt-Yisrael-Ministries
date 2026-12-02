"use client";

import { useState, type FormEvent } from "react";

type Status = { tone: "error" | "success"; text: string } | null;

export default function ContactForm({ email }: { email: string }) {
  const [form, setForm] = useState({ name: "", email: "", message: "", website: "" });
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setStatus(null);
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      let data: { detail?: unknown; ok?: boolean } = {};
      try {
        data = await response.json();
      } catch {
        /* keep the status message below */
      }
      if (!response.ok) {
        const detail =
          typeof data.detail === "string"
            ? data.detail
            : "The message could not be sent. Please try again.";
        throw new Error(detail);
      }
      setForm({ name: "", email: "", message: "", website: "" });
      setStatus({
        tone: "success",
        text: "Your message has been sent. Thank you, someone from the house will write back.",
      });
    } catch (error) {
      setStatus({
        tone: "error",
        text: error instanceof Error ? error.message : "The message could not be sent.",
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="border border-ink/10 bg-white p-6 shadow-card sm:p-8">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">Your name</span>
          <input
            required
            name="name"
            minLength={2}
            maxLength={80}
            autoComplete="name"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            className="field-input"
            placeholder="How we may address you"
          />
        </label>
        <label className="block">
          <span className="field-label">Email</span>
          <input
            required
            type="email"
            name="email"
            maxLength={160}
            autoComplete="email"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            className="field-input"
            placeholder="you@example.org"
          />
        </label>
      </div>

      <label className="mt-4 block">
        <span className="field-label">Message</span>
        <textarea
          required
          name="message"
          rows={6}
          minLength={10}
          maxLength={5000}
          value={form.message}
          onChange={(event) => setForm({ ...form, message: event.target.value })}
          className="field-input"
          placeholder="Tell us how we can help, or let us know you are coming."
        />
      </label>

      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={form.website}
        onChange={(event) => setForm({ ...form, website: event.target.value })}
        className="hidden"
      />

      {status ? (
        <p
          role="status"
          aria-live="polite"
          className={
            status.tone === "success"
              ? "mt-4 border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
              : "mt-4 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          }
        >
          {status.text}
        </p>
      ) : null}

      <button type="submit" disabled={sending} className="btn-dark mt-5 w-full disabled:opacity-60">
        {sending ? "Sending…" : "Send message"}
      </button>

      <p className="mt-3 text-xs leading-relaxed text-ink/45">
        Your email is only used to reply to this message.{" "}
        {email ? (
          <>
            Prefer email?{" "}
            <a href={`mailto:${email}`} className="underline decoration-gold/50 underline-offset-4 hover:text-gold">
              {email}
            </a>
            .
          </>
        ) : null}
      </p>
    </form>
  );
}

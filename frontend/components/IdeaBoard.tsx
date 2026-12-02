"use client";

import { useEffect, useState, type FormEvent } from "react";
import { givingApi, type Idea } from "@/lib/giving";

const STATUS_LABELS: Record<string, string> = {
  new: "Received",
  planned: "Planned",
  done: "Done",
  hidden: "Hidden",
};

function whenLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
}

export default function IdeaBoard({ initialIdeas = [] }: { initialIdeas?: Idea[] }) {
  const [ideas, setIdeas] = useState<Idea[] | null>(initialIdeas.length ? initialIdeas : null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (initialIdeas.length) return;
    let active = true;
    givingApi
      .ideas()
      .then((data) => {
        if (active) setIdeas(data.ideas);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load the ideas.");
      });
    return () => {
      active = false;
    };
  }, [initialIdeas]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setError(null);
    setDone(null);
    try {
      const result = await givingApi.submitIdea({ title, body, name, email, website });
      setIdeas((current) => [result.idea, ...(current || [])]);
      setTitle("");
      setBody("");
      setDone("Your idea is with the elders. Thank you for building the house.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the idea.");
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="container-page py-12 sm:py-16">
      {error ? (
        <p className="mb-6 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      ) : null}
      {done ? (
        <p className="mb-6 border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {done}
        </p>
      ) : null}

      <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
        <form onSubmit={submit} className="h-fit border border-ink/10 bg-white p-6 shadow-card lg:sticky lg:top-24">
          <p className="eyebrow">Bring an idea</p>
          <h2 className="mt-3 font-display text-2xl font-semibold text-midnight">
            What would build the house?
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-ink/60">
            A study, a project, a way to care for households, a feast the assembly could keep
            together. Every idea is read by the elders, and appears publicly once they mark it
            planned or done.
          </p>

          <div className="mt-5 space-y-4">
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/45">
                Title
              </span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                minLength={3}
                maxLength={140}
                className="mt-1.5 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm text-midnight outline-none focus:border-gold"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/45">
                The idea
              </span>
              <textarea
                rows={6}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                required
                minLength={10}
                maxLength={3000}
                className="mt-1.5 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm text-midnight outline-none focus:border-gold"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/45">
                Your name
              </span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                className="mt-1.5 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm text-midnight outline-none focus:border-gold"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/45">
                Email, optional
              </span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1.5 w-full border border-ink/15 bg-white px-3 py-2.5 text-sm text-midnight outline-none focus:border-gold"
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
            <button type="submit" disabled={sending} className="btn-dark w-full py-3">
              {sending ? "Sending…" : "Send the idea"}
            </button>
          </div>
        </form>

        <div>
          <h2 className="font-display text-2xl font-semibold text-midnight">Ideas from the community</h2>
          {ideas === null ? (
            <p className="mt-4 text-sm text-ink/50">Loading the ideas…</p>
          ) : ideas.length === 0 ? (
            <p className="mt-4 text-sm text-ink/60">
              No ideas yet. Be the first to bring one for the building up of the house.
            </p>
          ) : (
            <ul className="mt-5 space-y-4">
              {ideas.map((idea) => (
                <li key={idea.id} className="border border-ink/10 bg-white p-5 shadow-card">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h3 className="font-display text-lg font-semibold text-midnight">{idea.title}</h3>
                    <span className="border border-gold/40 bg-gold/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-gold">
                      {STATUS_LABELS[idea.status] || idea.status}
                    </span>
                  </div>
                  <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink/70">{idea.body}</p>
                  <p className="mt-3 text-[11px] uppercase tracking-[0.14em] text-ink/40">
                    {idea.author || "A member"} · {whenLabel(idea.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

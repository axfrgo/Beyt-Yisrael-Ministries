"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import AudioEditor from "@/components/AudioEditor";
import PageHero from "@/components/PageHero";
import { communityApi } from "@/lib/community";
import {
  AUDIO_KIND_LABELS,
  audioApi,
  type AudioCreatorProfile,
  type AudioDraft,
  type AudioItem,
  type AudioKind,
} from "@/lib/audio";

const EMPTY_DRAFT: AudioDraft = {
  title: "",
  description: "",
  kind: "teaching",
  category: "",
  audio_url: "",
  cover_url: "",
  transcript: "",
};

const KIND_OPTIONS: AudioKind[] = ["music", "podcast", "audiobook", "teaching"];

const STATUS_LABELS: Record<string, string> = {
  pending: "In review",
  approved: "Published",
  hidden: "Hidden",
};

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "approved", label: "Published" },
  { value: "pending", label: "In review" },
  { value: "hidden", label: "Hidden" },
];

function draftFrom(item: AudioItem): AudioDraft {
  return {
    title: item.title,
    description: item.description,
    kind: item.kind,
    category: item.category,
    audio_url: item.audio_url,
    cover_url: item.cover_url,
    transcript: item.transcript,
  };
}

function statusClass(status: string): string {
  if (status === "approved") return "text-emerald-600";
  if (status === "hidden") return "text-red-500";
  return "text-amber-600";
}

export default function AudioStudioPage() {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [memberName, setMemberName] = useState("");
  const [creator, setCreator] = useState<AudioCreatorProfile | null>(null);
  const [profile, setProfile] = useState({ display_name: "", bio: "" });
  const [draft, setDraft] = useState<AudioDraft>(EMPTY_DRAFT);
  const [editing, setEditing] = useState<number | null>(null);
  const [term, setTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [audioProgress, setAudioProgress] = useState<number | null>(null);
  const [coverProgress, setCoverProgress] = useState<number | null>(null);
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
        return audioApi.me();
      })
      .then((data) => {
        const found = data?.creator || null;
        setCreator(found);
        setProfile(
          found
            ? { display_name: found.display_name, bio: found.bio }
            : { display_name: signedInName, bio: "" },
        );
      })
      .catch(() => setSignedIn(false))
      .finally(() => setLoading(false));
  }, []);

  const items = creator?.items || [];

  const counts = useMemo(() => {
    return {
      approved: items.filter((item) => item.status === "approved").length,
      pending: items.filter((item) => item.status === "pending").length,
      hidden: items.filter((item) => item.status === "hidden").length,
      plays: items.reduce((total, item) => total + item.plays, 0),
    };
  }, [items]);

  const visibleItems = useMemo(() => {
    const needle = term.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!needle) return true;
      return `${item.title} ${item.description} ${item.category}`.toLowerCase().includes(needle);
    });
  }, [items, statusFilter, term]);

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const data = await audioApi.saveCreator(profile);
      setCreator(data.creator);
      setSaved(
        data.creator.approved
          ? "Creator profile saved."
          : "Creator profile sent. A member of the ministry reviews every creator before audio appears in the library.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the creator profile.");
    } finally {
      setBusy(false);
    }
  };

  const submitAudio = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const data = editing
        ? await audioApi.update(editing, draft)
        : await audioApi.create(draft);
      setCreator(data.creator);
      setDraft(EMPTY_DRAFT);
      setEditing(null);
      setSaved(
        editing
          ? "Audio updated and sent back for review."
          : "Audio sent. It appears in the library once the elders approve it.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the audio piece.");
    } finally {
      setBusy(false);
    }
  };

  const upload = async (file: File, kind: "audio" | "cover") => {
    setError(null);
    setSaved(null);
    const setProgress = kind === "audio" ? setAudioProgress : setCoverProgress;
    setProgress(0);
    try {
      const data = await audioApi.upload(file, kind, setProgress);
      setDraft((current) => ({
        ...current,
        ...(kind === "audio" ? { audio_url: data.url } : { cover_url: data.url }),
      }));
      setSaved(kind === "audio" ? "Audio uploaded and added to the form." : "Cover uploaded and added to the form.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload that file.");
    } finally {
      setProgress(null);
    }
  };

  const applyEditedAudio = async (file: File) => {
    setAudioProgress(0);
    try {
      const data = await audioApi.upload(file, "audio", setAudioProgress);
      setDraft((current) => ({ ...current, audio_url: data.url }));
      setSaved("Edited audio uploaded. Give it a listen, then send the piece for review.");
    } finally {
      setAudioProgress(null);
    }
  };

  const edit = (item: AudioItem) => {
    setEditing(item.id);
    setDraft(draftFrom(item));
    setSaved(null);
    setError(null);
    document.getElementById("release-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const startNew = () => {
    setEditing(null);
    setDraft(EMPTY_DRAFT);
    setSaved(null);
    document.getElementById("release-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const remove = async (item: AudioItem) => {
    if (!window.confirm(`Remove ${item.title}?`)) return;
    setBusy(true);
    try {
      await audioApi.remove(item.id);
      setCreator((current) =>
        current ? { ...current, items: current.items.filter((entry) => entry.id !== item.id) } : current,
      );
      if (editing === item.id) {
        setEditing(null);
        setDraft(EMPTY_DRAFT);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove the audio piece.");
    } finally {
      setBusy(false);
    }
  };

  const approved = Boolean(creator?.approved);

  return (
    <>
      <PageHero
        kicker="Community audio library"
        title="Your creator studio"
        subtitle="Release music, podcasts, audio books and teachings, keep your catalog in order, and see how the house is listening. The ministry approves each creator and each piece before it is published."
      />

      <section className="container-page py-10 sm:py-12">
        {loading ? <p className="text-sm text-ink/50">Opening your creator studio…</p> : null}

        {!loading && !signedIn ? (
          <div className="mx-auto max-w-lg border border-ink/10 bg-white p-7 text-center shadow-card">
            <h2 className="font-display text-2xl font-semibold text-midnight">Sign in first</h2>
            <p className="mt-2 text-sm text-ink/60">
              The audio library is for members of the community, so every creator is known.
            </p>
            <Link href="/community/join" className="btn-dark mt-5 inline-flex px-5 py-3">
              Sign in or create an account
            </Link>
          </div>
        ) : null}

        {signedIn ? (
          <div className="space-y-7">
            {creator ? (
              <section className="border border-ink/10 bg-white p-6 shadow-card sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="eyebrow">Creator dashboard</p>
                    <h2 className="mt-2 font-display text-3xl font-semibold text-midnight">
                      {creator.display_name}
                    </h2>
                    <p className="mt-1 text-[10.5px] uppercase tracking-[0.16em] text-ink/40">
                      @{creator.username} · Signed in as {memberName}
                    </p>
                    <p
                      className={
                        approved
                          ? "mt-3 inline-block border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-700"
                          : "mt-3 inline-block border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-700"
                      }
                    >
                      {approved ? "Approved creator" : "Waiting for approval"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/community/${creator.username}`} className="btn-outline px-4 py-2.5 text-[10px]">
                      Public profile
                    </Link>
                    <Link href="/community/audio" className="btn-dark px-4 py-2.5 text-[10px]">
                      Audio library
                    </Link>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { label: "Published", value: counts.approved },
                    { label: "In review", value: counts.pending },
                    { label: "Hidden", value: counts.hidden },
                    { label: "Listens", value: counts.plays },
                  ].map((stat) => (
                    <div key={stat.label} className="border border-ink/10 bg-parchment/50 px-4 py-3">
                      <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink/45">
                        {stat.label}
                      </p>
                      <p className="mt-1 font-display text-2xl font-semibold text-midnight">{stat.value}</p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {error ? (
              <p className="border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
            ) : null}
            {saved ? (
              <p className="border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{saved}</p>
            ) : null}

            <div className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr]">
              <div className="space-y-6">
                <form onSubmit={saveProfile} className="border border-ink/10 bg-white p-6 shadow-card">
                  <p className="eyebrow">Creator profile</p>
                  <h2 className="mt-2 font-display text-2xl font-semibold text-midnight">
                    {creator ? "Your public creator details" : "Open your creator profile"}
                  </h2>
                  <p className="mt-2 text-[13px] leading-relaxed text-ink/55">
                    {creator
                      ? "This name and introduction appear in the audio library and in the creator section of your community profile."
                      : `You are signing in as ${memberName}. Your creator section appears on your public profile once the ministry approves it.`}
                  </p>

                  <div className="mt-5 space-y-4">
                    <label className="block">
                      <span className="field-label">Creator name</span>
                      <input
                        required
                        minLength={2}
                        maxLength={80}
                        value={profile.display_name}
                        onChange={(event) => setProfile({ ...profile, display_name: event.target.value })}
                        className="field-input"
                      />
                    </label>
                    <label className="block">
                      <span className="field-label">About your work</span>
                      <textarea
                        rows={4}
                        maxLength={600}
                        value={profile.bio}
                        onChange={(event) => setProfile({ ...profile, bio: event.target.value })}
                        placeholder="What you release, and how it serves the house."
                        className="field-input leading-relaxed"
                      />
                    </label>
                    <button type="submit" disabled={busy} className="btn-dark w-full py-3">
                      {creator ? "Save creator profile" : "Send for approval"}
                    </button>
                  </div>
                </form>

                <div className="border border-ink/10 bg-white p-6 shadow-card">
                  <p className="eyebrow">How approval works</p>
                  <ol className="mt-4 space-y-3 text-sm leading-relaxed text-ink/60">
                    <li className="flex gap-3">
                      <span className="font-display text-gold">1</span>
                      Open your creator profile and send it for approval.
                    </li>
                    <li className="flex gap-3">
                      <span className="font-display text-gold">2</span>
                      Once approved, upload or link your music, podcasts, audio books and teachings.
                    </li>
                    <li className="flex gap-3">
                      <span className="font-display text-gold">3</span>
                      Every piece is reviewed before it is published to the library.
                    </li>
                    <li className="flex gap-3">
                      <span className="font-display text-gold">4</span>
                      Edits send a piece back for review. You can hide or remove anything you have released.
                    </li>
                  </ol>
                </div>
              </div>

              <div className="space-y-6">
                {!approved ? (
                  <div className="border border-amber-200 bg-amber-50 p-6">
                    <p className="font-display text-xl font-semibold text-midnight">
                      {creator ? "Your creator profile is in review" : "Open a creator profile to begin"}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-ink/65">
                      {creator
                        ? "The ministry reviews every creator before audio can be published. You can still open the library and listen while you wait."
                        : "Send your creator profile for approval. Once the ministry approves it, the release form and the creator section on your profile become available."}
                    </p>
                    <Link
                      href="/community/audio"
                      className="mt-4 inline-block text-[10.5px] font-semibold uppercase tracking-[0.16em] text-gold hover:underline"
                    >
                      Visit the audio library
                    </Link>
                  </div>
                ) : (
                  <form
                    id="release-form"
                    onSubmit={submitAudio}
                    className="scroll-mt-28 border border-ink/10 bg-white p-6 shadow-card"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="eyebrow">{editing ? "Edit release" : "New release"}</p>
                        <h2 className="mt-2 font-display text-2xl font-semibold text-midnight">
                          {editing ? "Update the piece" : "Add to the library"}
                        </h2>
                      </div>
                      {editing ? (
                        <button
                          type="button"
                          onClick={startNew}
                          className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45 hover:text-midnight"
                        >
                          Start a new release
                        </button>
                      ) : null}
                    </div>

                    <div className="mt-5 space-y-4">
                      <label className="block">
                        <span className="field-label">Title</span>
                        <input
                          required
                          minLength={3}
                          maxLength={120}
                          value={draft.title}
                          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                          className="field-input"
                        />
                      </label>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block">
                          <span className="field-label">Kind</span>
                          <select
                            value={draft.kind}
                            onChange={(event) =>
                              setDraft({ ...draft, kind: event.target.value as AudioKind })
                            }
                            className="field-input"
                          >
                            {KIND_OPTIONS.map((option) => (
                              <option key={option} value={option}>
                                {AUDIO_KIND_LABELS[option]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className="field-label">Category</span>
                          <input
                            maxLength={60}
                            value={draft.category}
                            onChange={(event) => setDraft({ ...draft, category: event.target.value })}
                            placeholder="Worship, study, story"
                            className="field-input"
                          />
                        </label>
                      </div>

                      <div>
                        <span className="field-label">Audio file</span>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <label
                            className={
                              audioProgress !== null
                                ? "btn-outline cursor-wait px-4 py-2.5 text-[10px] opacity-70"
                                : "btn-outline cursor-pointer px-4 py-2.5 text-[10px]"
                            }
                          >
                            {audioProgress !== null ? `Uploading ${audioProgress}%` : "Upload audio"}
                            <input
                              type="file"
                              accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.webm"
                              className="hidden"
                              disabled={audioProgress !== null}
                              onChange={(event) => {
                                const file = event.target.files?.[0];
                                event.target.value = "";
                                if (file) upload(file, "audio");
                              }}
                            />
                          </label>
                          <span className="text-[11px] text-ink/45">
                            MP3, M4A, AAC, WAV, OGG or WEBM up to 40 MB
                          </span>
                        </div>
                        <input
                          required
                          maxLength={800}
                          value={draft.audio_url}
                          onChange={(event) => setDraft({ ...draft, audio_url: event.target.value })}
                          placeholder="or paste https://... or /media/..."
                          className="field-input mt-2"
                        />
                        {draft.audio_url ? (
                          <>
                            <audio controls preload="none" src={draft.audio_url} className="mt-2 w-full" />
                            <AudioEditor
                              src={draft.audio_url}
                              onTranscript={(text) =>
                                setDraft((current) => ({ ...current, transcript: text }))
                              }
                              onApply={applyEditedAudio}
                            />
                          </>
                        ) : null}
                      </div>

                      <div>
                        <span className="field-label">Cover image</span>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <label
                            className={
                              coverProgress !== null
                                ? "btn-outline cursor-wait px-4 py-2.5 text-[10px] opacity-70"
                                : "btn-outline cursor-pointer px-4 py-2.5 text-[10px]"
                            }
                          >
                            {coverProgress !== null ? `Uploading ${coverProgress}%` : "Upload cover"}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="hidden"
                              disabled={coverProgress !== null}
                              onChange={(event) => {
                                const file = event.target.files?.[0];
                                event.target.value = "";
                                if (file) upload(file, "cover");
                              }}
                            />
                          </label>
                          <span className="text-[11px] text-ink/45">JPEG, PNG or WEBP up to 8 MB</span>
                        </div>
                        <input
                          maxLength={600}
                          value={draft.cover_url}
                          onChange={(event) => setDraft({ ...draft, cover_url: event.target.value })}
                          placeholder="or paste https://... or /media/..."
                          className="field-input mt-2"
                        />
                        {draft.cover_url ? (
                          <img
                            src={draft.cover_url}
                            alt=""
                            className="mt-2 h-24 w-24 border border-ink/10 object-cover"
                          />
                        ) : null}
                      </div>

                      <label className="block">
                        <span className="field-label">Description</span>
                        <textarea
                          rows={3}
                          maxLength={2000}
                          value={draft.description}
                          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                          placeholder="What this release is, and who it is for."
                          className="field-input leading-relaxed"
                        />
                      </label>

                      <label className="block">
                        <span className="field-label">Transcript</span>
                        <textarea
                          rows={5}
                          maxLength={20000}
                          value={draft.transcript}
                          onChange={(event) => setDraft({ ...draft, transcript: event.target.value })}
                          placeholder="Use the editor to transcribe the clip, or paste and edit a transcript here."
                          className="field-input leading-relaxed"
                        />
                      </label>

                      <button type="submit" disabled={busy} className="btn-gold w-full py-3">
                        {editing ? "Save and send for review" : "Send for review"}
                      </button>
                      <p className="text-center text-[11px] text-ink/45">
                        {editing
                          ? "Changes are reviewed again before the piece returns to the library."
                          : "Your release stays private until the elders approve it."}
                      </p>
                    </div>
                  </form>
                )}

                <div className="border border-ink/10 bg-white p-6 shadow-card">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="eyebrow">Catalog</p>
                      <h2 className="mt-2 font-display text-2xl font-semibold text-midnight">Your audio</h2>
                    </div>
                    {approved ? (
                      <button
                        type="button"
                        onClick={startNew}
                        className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gold hover:underline"
                      >
                        New release
                      </button>
                    ) : null}
                  </div>

                  {items.length > 0 ? (
                    <>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {STATUS_FILTERS.map((filter) => {
                          const total =
                            filter.value === "all"
                              ? items.length
                              : items.filter((item) => item.status === filter.value).length;
                          return (
                            <button
                              key={filter.value}
                              type="button"
                              onClick={() => setStatusFilter(filter.value)}
                              className={
                                statusFilter === filter.value
                                  ? "min-h-9 bg-midnight px-3 py-1.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-parchment"
                                  : "min-h-9 border border-ink/15 px-3 py-1.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-ink/50 hover:border-gold"
                              }
                            >
                              {filter.label} ({total})
                            </button>
                          );
                        })}
                      </div>
                      <input
                        value={term}
                        onChange={(event) => setTerm(event.target.value)}
                        placeholder="Search your catalog"
                        className="field-input mt-3"
                      />
                    </>
                  ) : null}

                  {!creator ? (
                    <p className="mt-3 text-sm text-ink/50">Open a creator profile to begin.</p>
                  ) : items.length === 0 ? (
                    <p className="mt-3 text-sm text-ink/50">Nothing shared yet.</p>
                  ) : visibleItems.length === 0 ? (
                    <p className="mt-4 border border-dashed border-ink/15 px-4 py-8 text-center text-sm text-ink/50">
                      No releases match that search.
                    </p>
                  ) : (
                    <ul className="mt-4 space-y-5">
                      {visibleItems.map((item) => (
                        <li key={item.id} className="border-t border-ink/10 pt-5 first:border-t-0 first:pt-0">
                          <div className="flex gap-4">
                            {item.cover_url ? (
                              <img
                                src={item.cover_url}
                                alt=""
                                loading="lazy"
                                className="h-16 w-16 shrink-0 border border-ink/10 object-cover"
                              />
                            ) : null}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <p className="font-semibold text-midnight">{item.title}</p>
                                  <p className="text-[10.5px] uppercase tracking-[0.14em] text-ink/40">
                                    {AUDIO_KIND_LABELS[item.kind]}
                                    {item.category ? ` · ${item.category}` : ""}
                                  </p>
                                </div>
                                <span
                                  className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${statusClass(item.status)}`}
                                >
                                  {STATUS_LABELS[item.status] || item.status}
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] text-ink/40">
                                {item.created_label} · {item.plays} {item.plays === 1 ? "listen" : "listens"}
                              </p>
                              <audio controls preload="none" src={item.audio_url} className="mt-3 w-full" />
                              <div className="mt-3 flex gap-4 text-[10px] font-semibold uppercase tracking-[0.14em]">
                                <button
                                  type="button"
                                  onClick={() => edit(item)}
                                  disabled={busy}
                                  className="text-ink/45 hover:text-midnight"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => remove(item)}
                                  disabled={busy}
                                  className="text-red-500 hover:underline"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex flex-wrap gap-4 border-t border-ink/10 pt-4 text-[10.5px] font-semibold uppercase tracking-[0.16em]">
                  <Link href="/community/audio" className="text-midnight hover:text-gold">
                    The audio library
                  </Link>
                  {creator ? (
                    <Link href={`/community/${creator.username}`} className="text-ink/45 hover:text-midnight">
                      Your public profile
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { communityApi } from "@/lib/community";
import type { CommunityMember, CommunityPost, CommunityProfile } from "@/lib/community";
import { AUDIO_KIND_LABELS, audioApi, type AudioCreator, type AudioItem } from "@/lib/audio";
import PostCard, { Avatar } from "./PostCard";

export default function ProfileView({ username }: { username: string }) {
  const [profile, setProfile] = useState<CommunityProfile | null>(null);
  const [me, setMe] = useState<CommunityMember | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: "", bio: "", avatar: "" });
  const [creatorAudio, setCreatorAudio] = useState<{
    creator: AudioCreator;
    items: AudioItem[];
  } | null>(null);
  const trackedAudio = useRef<Set<number>>(new Set());

  useEffect(() => {
    let alive = true;
    setError(null);
    communityApi
      .profile(username)
      .then((data) => {
        if (!alive) return;
        setProfile(data);
        setForm({ name: data.member.name, bio: data.member.bio, avatar: data.member.avatar });
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : "Could not load that profile.");
      });
    communityApi
      .me()
      .then((data) => {
        if (alive) setMe(data.member);
      })
      .catch(() => {
        if (alive) setMe(null);
      });
    audioApi
      .creator(username)
      .then((data) => {
        if (alive && data.creator) setCreatorAudio({ creator: data.creator, items: data.items });
      })
      .catch(() => {
        if (alive) setCreatorAudio(null);
      });
    return () => {
      alive = false;
    };
  }, [username]);

  const trackAudio = (id: number) => {
    if (trackedAudio.current.has(id)) return;
    trackedAudio.current.add(id);
    audioApi.play(id).catch(() => undefined);
  };

  const toggleFollow = async () => {
    if (!profile || busy) return;
    if (!me) return;
    setBusy(true);
    setError(null);
    try {
      const result = await communityApi.follow(profile.member.username);
      setProfile({
        ...profile,
        followed_by_me: result.following,
        followers: result.followers,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that follow.");
    } finally {
      setBusy(false);
    }
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!profile || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await communityApi.updateMe(form);
      setProfile({ ...profile, member: result.member });
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  };

  const update = (next: CommunityPost) => {
    setProfile((current) =>
      current
        ? { ...current, posts: current.posts.map((post) => (post.id === next.id ? next : post)) }
        : current,
    );
  };

  const remove = (id: number) => {
    setProfile((current) =>
      current ? { ...current, posts: current.posts.filter((post) => post.id !== id) } : current,
    );
  };

  if (error && !profile) {
    return (
      <section className="container-page py-16 sm:py-20">
        <div className="mx-auto max-w-lg border border-ink/10 bg-white px-8 py-12 text-center">
          <h1 className="font-display text-2xl font-semibold text-midnight">Profile not found</h1>
          <p className="mt-3 text-sm text-ink/55">{error}</p>
          <Link href="/community" className="btn-dark mt-6 px-5 py-3 text-[10.5px]">
            Back to the community
          </Link>
        </div>
      </section>
    );
  }

  if (!profile) {
    return (
      <section className="container-page py-16">
        <p className="text-sm text-ink/45">Loading that public profile…</p>
      </section>
    );
  }

  const { member } = profile;

  return (
    <>
      <section className="relative overflow-hidden bg-midnight pb-12 pt-24 text-parchment">
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            background:
              "radial-gradient(circle at 15% 10%, rgba(181,139,70,0.35), transparent 42%), radial-gradient(circle at 85% 90%, rgba(181,139,70,0.2), transparent 48%)",
          }}
        />
        <div className="container-page relative">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-center gap-5">
              <Avatar name={member.name} src={member.avatar} className="h-20 w-20 border-gold/60 text-2xl" />
              <div className="min-w-0">
                <p className="eyebrow">Public profile</p>
                <h1 className="display mt-2 break-words text-3xl leading-tight sm:text-4xl">{member.name}</h1>
                <p className="mt-1 text-[10.5px] uppercase tracking-[0.18em] text-parchment/50">
                  @{member.username} · With us since {member.joined}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex gap-6 text-[10px] uppercase tracking-[0.16em] text-parchment/55">
                <span>
                  <span className="block font-display text-xl text-parchment">{profile.posts.length}</span>
                  Posts
                </span>
                <span>
                  <span className="block font-display text-xl text-parchment">{profile.followers}</span>
                  Followers
                </span>
                <span>
                  <span className="block font-display text-xl text-parchment">{profile.following}</span>
                  Following
                </span>
              </div>

              {profile.is_me ? (
                <button
                  type="button"
                  onClick={() => setEditing((value) => !value)}
                  className="btn-outline px-4 py-2.5 text-[10px]"
                >
                  {editing ? "Close editor" : "Edit profile"}
                </button>
              ) : me ? (
                <button
                  type="button"
                  onClick={toggleFollow}
                  disabled={busy}
                  className={
                    profile.followed_by_me
                      ? "btn-outline px-4 py-2.5 text-[10px] disabled:opacity-60"
                      : "btn-gold px-4 py-2.5 text-[10px] disabled:opacity-60"
                  }
                >
                  {busy ? "Saving…" : profile.followed_by_me ? "Following" : "Follow"}
                </button>
              ) : (
                <Link href="/community/join" className="btn-gold px-4 py-2.5 text-[10px]">
                  Sign in to follow
                </Link>
              )}
            </div>
          </div>

          {member.bio ? (
            <p className="mt-6 max-w-2xl text-[15px] leading-relaxed text-parchment/70">{member.bio}</p>
          ) : null}
        </div>
      </section>

      <section className="container-page py-10 sm:py-14">
        {error ? (
          <p className="mb-5 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        ) : null}

        {creatorAudio ? (
          <section className="mb-8 border border-gold/35 bg-white p-6 shadow-card sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="eyebrow">Approved creator</p>
                <h2 className="mt-2 font-display text-2xl font-semibold text-midnight">
                  {creatorAudio.creator.display_name}
                </h2>
              </div>
              <Link href="/community/audio" className="btn-outline px-4 py-2.5 text-[10px] uppercase tracking-[0.14em]">
                Audio library
              </Link>
            </div>
            {creatorAudio.creator.bio ? (
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink/60">{creatorAudio.creator.bio}</p>
            ) : null}
            {creatorAudio.items.length ? (
              <div className="mt-5 space-y-4">
                {creatorAudio.items.map((item) => (
                  <div key={item.id} className="border-t border-ink/10 pt-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-display text-lg font-semibold text-midnight">{item.title}</h3>
                      <p className="text-[10px] uppercase tracking-[0.14em] text-gold">
                        {AUDIO_KIND_LABELS[item.kind]} · {item.plays}{" "}
                        {item.plays === 1 ? "listen" : "listens"}
                      </p>
                    </div>
                    {item.description ? (
                      <p className="mt-1 text-sm leading-relaxed text-ink/60">{item.description}</p>
                    ) : null}
                    <audio
                      controls
                      preload="none"
                      src={item.audio_url}
                      onPlay={() => trackAudio(item.id)}
                      className="mt-3 w-full"
                    />
                    {item.transcript ? (
                      <details className="mt-2 text-sm text-ink/60">
                        <summary className="cursor-pointer text-[10px] font-semibold uppercase tracking-[0.16em] text-gold">
                          Transcript
                        </summary>
                        <p className="mt-2 whitespace-pre-line leading-relaxed">{item.transcript}</p>
                      </details>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-ink/45">Nothing has been published here yet.</p>
            )}
          </section>
        ) : null}

        {editing && profile.is_me ? (
          <form onSubmit={save} className="mb-6 border border-ink/10 bg-white p-6 shadow-card">
            <h2 className="font-display text-xl font-semibold text-midnight">Your public profile</h2>
            <p className="mt-1 text-sm text-ink/55">
              Everyone sees this page. Keep the email address private; it is never shown.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">Name</span>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  className="field-input"
                />
              </label>
              <label className="block">
                <span className="field-label">Photo link</span>
                <input
                  value={form.avatar}
                  onChange={(event) => setForm({ ...form, avatar: event.target.value })}
                  className="field-input"
                  placeholder="https://..."
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="field-label">About you</span>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={form.bio}
                  onChange={(event) => setForm({ ...form, bio: event.target.value })}
                  className="field-input leading-relaxed"
                  placeholder="A verse, a word about your walk, or how you serve."
                />
              </label>
            </div>
            <div className="mt-4 flex justify-end">
              <button type="submit" disabled={busy} className="btn-dark px-5 py-3 text-[10.5px]">
                {busy ? "Saving…" : "Save profile"}
              </button>
            </div>
          </form>
        ) : null}

        <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
          Posts from {member.name}
        </h2>

        <div className="mt-5 space-y-5">
          {profile.posts.length ? (
            profile.posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                signedIn={Boolean(me)}
                onChange={update}
                onRemoved={remove}
              />
            ))
          ) : (
            <p className="border border-ink/10 bg-white px-5 py-12 text-center text-sm text-ink/45">
              Nothing shared here yet.
            </p>
          )}
        </div>

        <div className="mt-8 flex flex-wrap gap-4 border-t border-ink/10 pt-5 text-[10.5px] font-semibold uppercase tracking-[0.16em]">
          <Link href="/community" className="text-midnight hover:text-gold">
            All of the community
          </Link>
          <Link href="/library" className="text-ink/45 hover:text-midnight">
            Video library
          </Link>
        </div>
      </section>
    </>
  );
}

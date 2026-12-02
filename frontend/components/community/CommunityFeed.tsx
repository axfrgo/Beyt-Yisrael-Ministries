"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/config";
import { communityApi } from "@/lib/community";
import type { CommunityMember, CommunityPost, DirectoryMember } from "@/lib/community";
import PostCard, { Avatar } from "./PostCard";

export default function CommunityFeed() {
  const [me, setMe] = useState<CommunityMember | null>(null);
  const [checked, setChecked] = useState(false);
  const [counts, setCounts] = useState({ followers: 0, following: 0 });
  const [feed, setFeed] = useState<"all" | "following">("all");
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [people, setPeople] = useState<DirectoryMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [image, setImage] = useState("");
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    let alive = true;
    communityApi
      .me()
      .then((data) => {
        if (!alive) return;
        setMe(data.member);
        setCounts({ followers: data.followers, following: data.following });
      })
      .catch(() => {
        if (alive) setMe(null);
      })
      .finally(() => {
        if (alive) setChecked(true);
      });
    communityApi
      .members()
      .then((data) => {
        if (alive) setPeople(data.members);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    communityApi
      .posts(feed)
      .then((data) => {
        if (alive) setPosts(data.posts);
      })
      .catch((err) => {
        if (alive) {
          setError(err instanceof Error ? err.message : "Could not load the community feed.");
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [feed, checked]);

  const share = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!me || posting || (!body.trim() && !image.trim())) return;
    setPosting(true);
    setError(null);
    try {
      const created = await communityApi.createPost({ body: body.trim(), image: image.trim() });
      setPosts((current) => [created, ...current]);
      setBody("");
      setImage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish that post.");
    } finally {
      setPosting(false);
    }
  };

  const update = useCallback((next: CommunityPost) => {
    setPosts((current) => current.map((post) => (post.id === next.id ? next : post)));
  }, []);

  const remove = useCallback((id: number) => {
    setPosts((current) => current.filter((post) => post.id !== id));
  }, []);

  const follow = async (username: string) => {
    if (!me) return;
    setError(null);
    try {
      const result = await communityApi.follow(username);
      setPeople((current) =>
        current.map((person) =>
          person.username === username
            ? { ...person, followed_by_me: result.following, followers: result.followers }
            : person,
        ),
      );
      setCounts((current) => ({
        ...current,
        following: Math.max(0, current.following + (result.following ? 1 : -1)),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that follow.");
    }
  };

  const suggestions = people.filter((person) => !person.is_me).slice(0, 8);

  return (
    <section className="container-page grid gap-8 py-10 sm:py-14 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0 space-y-5">
        {me ? (
          <form onSubmit={share} className="border border-ink/10 bg-white p-5 shadow-card">
            <div className="flex items-start gap-3">
              <Avatar name={me.name} src={me.avatar} className="h-11 w-11" />
              <div className="min-w-0 flex-1">
                <label className="block">
                  <span className="sr-only">Share with the community</span>
                  <textarea
                    rows={3}
                    maxLength={3000}
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    placeholder={`Shalom ${me.name.split(" ")[0]}, what is on your heart today?`}
                    className="field-input min-h-[4.5rem] leading-relaxed"
                  />
                </label>
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <input
                    value={image}
                    onChange={(event) => setImage(event.target.value)}
                    className="field-input flex-1"
                    placeholder="Photo link (optional)"
                    aria-label="Photo link"
                  />
                  <button
                    type="submit"
                    disabled={posting || (!body.trim() && !image.trim())}
                    className="btn-dark px-5 py-2.5 text-[10.5px] disabled:opacity-50"
                  >
                    {posting ? "Sharing…" : "Share post"}
                  </button>
                </div>
              </div>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-4 border border-gold/30 bg-gold/[0.08] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold text-midnight">Join the conversation</h2>
              <p className="mt-1 text-sm text-ink/60">
                Create a public profile to post, comment, like and follow.
              </p>
            </div>
            <Link href="/community/join" className="btn-dark shrink-0 px-5 py-3 text-[10.5px]">
              Sign in or create an account
            </Link>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-b border-ink/10 pb-4">
          {(["all", "following"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setFeed(option)}
              disabled={option === "following" && !me}
              className={cn(
                "min-h-10 border px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] transition disabled:cursor-not-allowed disabled:opacity-40",
                feed === option
                  ? "border-midnight bg-midnight text-parchment"
                  : "border-ink/15 text-ink/60 hover:border-gold hover:text-midnight",
              )}
            >
              {option === "all" ? "Everyone" : "People you follow"}
            </button>
          ))}
        </div>

        {error ? (
          <p className="border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        ) : null}

        {loading && !posts.length ? (
          <p className="text-sm text-ink/45">Gathering the community feed…</p>
        ) : null}

        {!loading && !posts.length ? (
          <p className="border border-ink/10 bg-white px-5 py-12 text-center text-sm text-ink/45">
            No posts here yet. {me ? "Share the first word above." : "Sign in and share the first word."}
          </p>
        ) : null}

        <div className="space-y-5">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              signedIn={Boolean(me)}
              onChange={update}
              onRemoved={remove}
            />
          ))}
        </div>
      </div>

      <aside className="space-y-5">
        {me ? (
          <div className="border border-ink/10 bg-white p-5 shadow-card">
            <div className="flex items-center gap-3">
              <Avatar name={me.name} src={me.avatar} className="h-12 w-12" />
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-semibold text-midnight">{me.name}</p>
                <p className="truncate text-[10.5px] uppercase tracking-[0.14em] text-ink/40">
                  @{me.username}
                </p>
              </div>
            </div>
            {me.bio ? <p className="mt-3 text-sm leading-relaxed text-ink/60">{me.bio}</p> : null}
            <div className="mt-4 flex gap-6 border-t border-ink/10 pt-3 text-[10.5px] uppercase tracking-[0.14em] text-ink/45">
              <span>
                <span className="block font-display text-lg text-midnight">{counts.followers}</span>
                Followers
              </span>
              <span>
                <span className="block font-display text-lg text-midnight">{counts.following}</span>
                Following
              </span>
            </div>
            <div className="mt-4 flex flex-wrap gap-3 text-[10px] font-semibold uppercase tracking-[0.16em]">
              <Link href={`/community/${me.username}`} className="text-midnight hover:text-gold">
                Your public profile
              </Link>
              <button
                type="button"
                onClick={async () => {
                  await communityApi.logout().catch(() => undefined);
                  setMe(null);
                  setFeed("all");
                }}
                className="text-ink/40 hover:text-midnight"
              >
                Sign out
              </button>
            </div>
          </div>
        ) : null}

        {suggestions.length ? (
          <div className="border border-ink/10 bg-white p-5">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
              People to follow
            </h2>
            <ul className="mt-4 space-y-3">
              {suggestions.map((person) => (
                <li key={person.id} className="flex items-center gap-3">
                  <Link href={`/community/${person.username}`} aria-label={person.name}>
                    <Avatar name={person.name} src={person.avatar} className="h-9 w-9" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/community/${person.username}`}
                      className="block truncate text-sm font-medium text-midnight hover:text-gold"
                    >
                      {person.name}
                    </Link>
                    <p className="truncate text-[10px] uppercase tracking-[0.12em] text-ink/35">
                      {person.followers} {person.followers === 1 ? "follower" : "followers"}
                    </p>
                  </div>
                  {me ? (
                    <button
                      type="button"
                      onClick={() => follow(person.username)}
                      className={cn(
                        "shrink-0 border px-2.5 py-1.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] transition",
                        person.followed_by_me
                          ? "border-ink/15 text-ink/45 hover:border-midnight hover:text-midnight"
                          : "border-gold bg-gold/10 text-midnight hover:bg-gold/25",
                      )}
                    >
                      {person.followed_by_me ? "Following" : "Follow"}
                    </button>
                  ) : (
                    <Link
                      href="/community/join"
                      className="shrink-0 border border-ink/15 px-2.5 py-1.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-ink/45 hover:border-gold hover:text-midnight"
                    >
                      Follow
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="border border-ink/10 bg-gold/[0.07] p-5">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">More in the house</h2>
          <ul className="mt-4 space-y-2.5 text-sm text-ink/65">
            <li>
              <Link href="/library" className="transition hover:text-midnight">
                Video library
              </Link>
            </li>
            <li>
              <Link href="/events" className="transition hover:text-midnight">
                Gatherings and the calendar
              </Link>
            </li>
            <li>
              <Link href="/bible" className="transition hover:text-midnight">
                Open the Scriptures
              </Link>
            </li>
            <li>
              <Link href="/daily" className="transition hover:text-midnight">
                Verse of the day
              </Link>
            </li>
          </ul>
        </div>
      </aside>
    </section>
  );
}

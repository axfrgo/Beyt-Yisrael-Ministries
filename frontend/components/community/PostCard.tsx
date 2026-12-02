"use client";

import Link from "next/link";
import { useState } from "react";
import { assetUrl, cn } from "@/lib/config";
import { communityApi, whenLabel } from "@/lib/community";
import type { CommunityPost } from "@/lib/community";

export function Avatar({
  name,
  src,
  className = "h-10 w-10",
}: {
  name: string;
  src?: string;
  className?: string;
}) {
  const initial = (name || "?").trim().charAt(0).toUpperCase();
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-gold/40 bg-midnight font-display text-sm font-semibold text-gold-soft",
        className,
      )}
    >
      {src ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={assetUrl(src)} alt="" className="h-full w-full object-cover" />
      ) : (
        initial
      )}
    </span>
  );
}

export default function PostCard({
  post,
  signedIn,
  onChange,
  onRemoved,
}: {
  post: CommunityPost;
  signedIn: boolean;
  onChange: (post: CommunityPost) => void;
  onRemoved: (id: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<"" | "like" | "repost" | "comment" | "delete">("");
  const [error, setError] = useState<string | null>(null);

  const like = async () => {
    if (!signedIn || busy) return;
    setBusy("like");
    setError(null);
    try {
      const result = await communityApi.like(post.id);
      onChange({ ...post, liked_by_me: result.liked, likes: result.likes });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that like.");
    } finally {
      setBusy("");
    }
  };

  const repost = async () => {
    if (!signedIn || busy) return;
    setBusy("repost");
    setError(null);
    try {
      const result = await communityApi.repost(post.id);
      onChange({ ...post, reposted_by_me: result.reposted, reposts: result.reposts });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that repost.");
    } finally {
      setBusy("");
    }
  };

  const remove = async () => {
    if (!window.confirm("Remove this post from the community feed?")) return;
    setBusy("delete");
    setError(null);
    try {
      await communityApi.removePost(post.id);
      onRemoved(post.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove that post.");
      setBusy("");
    }
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!signedIn || !draft.trim() || busy) return;
    setBusy("comment");
    setError(null);
    try {
      const result = await communityApi.comment(post.id, draft.trim());
      onChange({
        ...post,
        comments: [...post.comments, result.comment].slice(-5),
        comments_count: result.comments_count,
      });
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that comment.");
    } finally {
      setBusy("");
    }
  };

  return (
    <article className="border border-ink/10 bg-white p-5 shadow-card">
      {post.last_reposter && !post.mine ? (
        <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-gold">
          Reposted by {post.last_reposter.name}
        </p>
      ) : null}

      <div className="flex items-center gap-3">
        <Link href={`/community/${post.author.username}`} aria-label={post.author.name}>
          <Avatar name={post.author.name} src={post.author.avatar} />
        </Link>
        <div className="min-w-0">
          <Link
            href={`/community/${post.author.username}`}
            className="block truncate text-sm font-semibold text-midnight hover:text-gold"
          >
            {post.author.name}
          </Link>
          <p className="truncate text-[10.5px] uppercase tracking-[0.14em] text-ink/40">
            @{post.author.username} · {whenLabel(post.created_at)}
          </p>
        </div>
      </div>

      {post.body ? (
        <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-ink/80">{post.body}</p>
      ) : null}

      {post.image ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={assetUrl(post.image)}
          alt=""
          className="mt-4 max-h-[28rem] w-full border border-ink/10 object-cover"
        />
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-ink/10 pt-3 text-[10.5px] font-semibold uppercase tracking-[0.14em]">
        <button
          type="button"
          onClick={like}
          disabled={!signedIn || Boolean(busy)}
          className={cn(
            "min-h-10 transition disabled:cursor-not-allowed disabled:opacity-45",
            post.liked_by_me ? "text-gold" : "text-ink/50 hover:text-midnight",
          )}
        >
          {post.liked_by_me ? "Liked" : "Like"} ({post.likes})
        </button>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="min-h-10 text-ink/50 transition hover:text-midnight"
        >
          Comment ({post.comments_count})
        </button>
        <button
          type="button"
          onClick={repost}
          disabled={!signedIn || Boolean(busy)}
          className={cn(
            "min-h-10 transition disabled:cursor-not-allowed disabled:opacity-45",
            post.reposted_by_me ? "text-gold" : "text-ink/50 hover:text-midnight",
          )}
        >
          {post.reposted_by_me ? "Reposted" : "Repost"} ({post.reposts})
        </button>
        {post.mine ? (
          <button
            type="button"
            onClick={remove}
            disabled={Boolean(busy)}
            className="ml-auto min-h-10 text-ink/35 transition hover:text-red-600 disabled:opacity-45"
          >
            Delete
          </button>
        ) : null}
      </div>

      {!signedIn ? (
        <p className="mt-3 text-xs text-ink/45">
          <Link href="/community/join" className="font-semibold text-midnight hover:text-gold">
            Sign in or create an account
          </Link>{" "}
          to like, comment, repost and follow.
        </p>
      ) : null}

      {error ? (
        <p className="mt-3 border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
      ) : null}

      {open ? (
        <div className="mt-4 space-y-3 border-t border-ink/10 pt-3">
          {post.comments.length ? (
            post.comments.map((comment) => (
              <div key={comment.id} className="flex items-start gap-2.5">
                <Avatar name={comment.author.name} src={comment.author.avatar} className="h-8 w-8" />
                <div className="min-w-0 border border-ink/10 bg-parchment/60 px-3 py-2">
                  <p className="text-[11px] font-semibold text-midnight">
                    <Link href={`/community/${comment.author.username}`} className="hover:text-gold">
                      {comment.author.name}
                    </Link>
                    <span className="ml-2 font-normal uppercase tracking-[0.12em] text-ink/35">
                      {whenLabel(comment.created_at)}
                    </span>
                  </p>
                  <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink/75">
                    {comment.body}
                  </p>
                </div>
              </div>
            ))
          ) : (
            <p className="text-xs text-ink/40">No comments yet. Be the first to reply.</p>
          )}

          {signedIn ? (
            <form onSubmit={send} className="flex items-start gap-2">
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Write a comment"
                maxLength={800}
                className="field-input flex-1"
                aria-label="Write a comment"
              />
              <button
                type="submit"
                disabled={Boolean(busy) || !draft.trim()}
                className="btn-dark px-4 py-2.5 text-[10.5px]"
              >
                {busy === "comment" ? "Sending" : "Reply"}
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

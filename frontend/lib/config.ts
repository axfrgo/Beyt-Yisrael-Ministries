const publicApi = (process.env.NEXT_PUBLIC_API_URL || "").trim();
const serverApi = (process.env.BACKEND_ORIGIN || "http://127.0.0.1:8000").trim();

// Server components need an absolute API origin. Browser code uses the Next
// rewrite at /api so cookies and the public origin stay the same.
export const API_BASE = (typeof window === "undefined" ? publicApi || serverApi : publicApi).replace(
  /\/+$/,
  "",
);

export function assetUrl(path?: string | null): string {
  if (!path) return "";
  if (/^(https?:)?\/\//.test(path) || path.startsWith("data:")) return path;
  // Media is proxied by Next (see next.config.mjs), so it always loads from this origin.
  return path.startsWith("/") ? path : `/${path}`;
}

/** Converts "#171f36" (or "#173") into "23 31 54" for rgb(var(--token) / alpha) tokens. */
export function hexToRgbTriplet(hex: string, fallback = "23 31 54"): string {
  const value = String(hex || "").trim().replace("#", "");
  const full =
    value.length === 3
      ? value
          .split("")
          .map((character) => character + character)
          .join("")
      : value;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;
  const numeric = Number.parseInt(full, 16);
  return `${(numeric >> 16) & 255} ${(numeric >> 8) & 255} ${numeric & 255}`;
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

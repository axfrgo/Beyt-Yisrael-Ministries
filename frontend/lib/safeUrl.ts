const SAFE_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);

/**
 * Admin-entered links are rendered as plain anchors. Keep them to ordinary
 * navigation, mail and telephone URLs so a stored `javascript:` value cannot
 * become script in a visitor's browser.
 */
export function safeHref(value: unknown, fallback = "#"): string {
  if (typeof value !== "string") return fallback;
  const href = value.trim();
  if (!href) return fallback;
  if (href.startsWith("#")) return href;
  if (href.startsWith("/") && !href.startsWith("//") && !href.startsWith("/\\")) {
    return href;
  }
  try {
    const parsed = new URL(href);
    if (SAFE_PROTOCOLS.has(parsed.protocol)) return href;
  } catch {
    // Not an absolute URL and not a site-relative path.
  }
  return fallback;
}

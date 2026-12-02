"use client";

import { useEffect, useState } from "react";

const VISITED_KEY = "bym-visited";
const SEEN_KEY = "bym-welcome-seen";

export default function WelcomeBanner({
  firstText,
  returningText,
  popupEnabled = false,
}: {
  firstText: string;
  returningText: string;
  popupEnabled?: boolean;
}) {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let returning = false;
    try {
      const seen = Boolean(window.localStorage.getItem(SEEN_KEY));
      if (popupEnabled && !seen) {
        setMessage(null);
        return;
      }
      returning = Boolean(window.localStorage.getItem(VISITED_KEY));
      if (!popupEnabled) window.localStorage.setItem(VISITED_KEY, new Date().toISOString());
    } catch {
      /* private browsing, show the first message */
    }
    setMessage(returning ? returningText : firstText);
  }, [firstText, returningText, popupEnabled]);

  if (!message) return null;

  return (
    <div className="container-page pt-8">
      <div className="border border-gold/30 bg-gold/[0.06] px-5 py-4 text-sm leading-relaxed text-ink/75">
        {message}
      </div>
    </div>
  );
}

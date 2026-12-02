export function Ornament({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-4 ${className}`} aria-hidden="true">
      <span className="h-px w-14 bg-gradient-to-r from-transparent to-gold/60" />
      <svg width="26" height="18" viewBox="0 0 26 18" fill="none" className="text-gold">
        <path d="M13 1.5 18.5 9 13 16.5 7.5 9 13 1.5Z" stroke="currentColor" strokeWidth="1" />
        <path d="M13 4.5 16.2 9 13 13.5 9.8 9 13 4.5Z" fill="currentColor" opacity="0.35" />
        <path d="M1 9h4M21 9h4" stroke="currentColor" strokeWidth="1" />
      </svg>
      <span className="h-px w-14 bg-gradient-to-l from-transparent to-gold/60" />
    </div>
  );
}

export function Emblem({ className = "", src }: { className?: string; src?: string }) {
  if (src) {
    return (
      <span className={`inline-flex items-center justify-center overflow-hidden rounded-full border border-gold/40 bg-midnight ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="h-full w-full object-cover" />
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center justify-center rounded-full border border-gold/40 bg-midnight text-gold ${className}`}>
      <svg viewBox="0 0 24 24" fill="none" className="h-1/2 w-1/2" aria-hidden="true">
        <path d="M12 3v18M6 6v6a6 6 0 0 0 12 0V6M9 21h6" stroke="currentColor" strokeWidth="1.2" />
      </svg>
    </span>
  );
}

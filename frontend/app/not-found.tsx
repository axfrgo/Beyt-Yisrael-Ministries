import Link from "next/link";
import { Ornament } from "@/components/Ornament";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-midnight px-6 text-center">
      <div className="max-w-lg">
        <Ornament />
        <p className="mt-8 text-[11px] font-semibold uppercase tracking-[0.28em] text-gold">Page not found</p>
        <h1 className="display mt-4 text-5xl text-parchment">This path is not in the scroll</h1>
        <p className="mt-5 text-sm leading-relaxed text-parchment/60">
          The page you were looking for may have moved. Return home, or open the Scriptures.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn-gold">
            Return home
          </Link>
          <Link href="/bible" className="btn-outline">
            Open the Scriptures
          </Link>
        </div>
      </div>
    </main>
  );
}

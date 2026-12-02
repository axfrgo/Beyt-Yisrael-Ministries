import { assetUrl } from "@/lib/config";

export default function PageHero({
  kicker,
  title,
  subtitle,
  image,
}: {
  kicker?: string | null;
  title?: string | null;
  subtitle?: string | null;
  image?: string | null;
}) {
  return (
    <section className="relative flex min-h-[340px] items-end overflow-hidden bg-midnight pb-14 pt-24 sm:min-h-[420px] sm:pb-16">
      {image ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={assetUrl(image)} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-midnight via-midnight/80 to-midnight/40" />
        </>
      ) : (
        <div
          className="absolute inset-0 opacity-40"
          style={{
            background:
              "radial-gradient(circle at 20% 10%, rgba(181,139,70,0.28), transparent 45%), radial-gradient(circle at 80% 80%, rgba(181,139,70,0.18), transparent 45%)",
          }}
        />
      )}
      <div className="container-page relative">
        {kicker ? <p className="eyebrow">{kicker}</p> : null}
        <h1 className="display mt-4 max-w-3xl text-4xl leading-[1.05] text-parchment sm:text-6xl">{title}</h1>
        {subtitle ? (
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-parchment/70 sm:text-base">{subtitle}</p>
        ) : null}
      </div>
    </section>
  );
}

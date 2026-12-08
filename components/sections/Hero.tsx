import type { CSSProperties } from "react";
import { site } from "@/data/site";
import { getSettings } from "@/lib/settings";
import { HeroRoles } from "./HeroRoles";
import { ResponsiveSiteImage } from "@/components/media/ResponsiveSiteImage";

// Keep the original pixel name styling behind the portrait.
function Name({ first, last, className = "" }: { first: string; last: string; className?: string }) {
  return (
    <span className={`block font-pixel font-bold uppercase leading-[0.9] tracking-normal ${className}`}>
      <span className="block md:inline">{first}</span>{" "}
      <span className="block md:inline">{last}</span>
    </span>
  );
}

const num = (v: string, fallback: number) => (v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : fallback);

export async function Hero() {
  const cfg = await getSettings();
  const roles = cfg.heroRoles.split("\n").map((r) => r.trim()).filter(Boolean);
  const size = "text-[17vw] md:whitespace-nowrap md:text-[11.2vw]";

  const [first, ...rest] = (cfg.heroName || site.name).trim().split(/\s+/);
  const last = rest.join(" ") || first;
  // The saved greeting may contain a name placeholder or the old literal name.
  // The name already has its own H1; do not repeat it in the smaller greeting.
  const savedGreeting = (cfg.heroGreeting || "Hi, I’m {name}.").trim();
  const nameSuffixes = ["{name}", `${first} ${last}`, first];
  let greeting = savedGreeting;
  for (const suffix of nameSuffixes) {
    const withoutPunctuation = greeting.replace(/[.!?,]+$/, "").trimEnd();
    if (withoutPunctuation.toLowerCase().endsWith(` ${suffix.toLowerCase()}`)) {
      greeting = withoutPunctuation.slice(0, -suffix.length).trimEnd();
      break;
    }
  }
  greeting = greeting.replaceAll("{name}", first).trim() || "Hi, I’m";

  // Photo controls from Site settings: size, and the point the photo is anchored to.
  const zoom = Math.min(200, Math.max(50, num(cfg.heroZoom, 100))) / 100;
  const x = Math.min(100, Math.max(0, num(cfg.heroPosX, 50)));
  const y = Math.min(100, Math.max(0, num(cfg.heroPosY, 100)));
  const photoStyle = { transform: `scale(${zoom})`, transformOrigin: `${x}% ${y}%`, objectPosition: `${x}% ${y}%` } as CSSProperties;

  return (
    <section className="public-hero public-hero-reflow grain relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-[var(--hero-bg)]">
      {/* Intro, name and description share the same vertical flow. The portrait
          still overlays the name, while greeting and copy stay readable above it. */}
      <div className="public-hero-heading relative px-3">
        <p className="public-hero-greeting relative z-40 font-pixel font-bold leading-none tracking-normal text-ink">
          {greeting}
        </p>
        <h1 aria-label={`${first} ${last}`} className={`relative z-0 text-[#c9a227]/25 ${size}`}>
          <Name first={first} last={last} />
          {/* Preserve the original two-layer tint without duplicating accessible text. */}
          <span aria-hidden="true" className="pointer-events-none absolute inset-0">
            <Name first={first} last={last} />
          </span>
        </h1>
        <p className="public-hero-intro public-hero-description relative z-40 text-left text-sm leading-snug text-ink/80">
          {cfg.valueStatement}
        </p>
      </div>

      {/* Layer 1: portrait */}
      <div className="public-hero-portrait absolute inset-x-0 bottom-0 top-14 z-10 mx-auto w-[min(100%,760px)] [mask-image:linear-gradient(to_bottom,#000_62%,transparent_100%)]">
        {cfg.heroImage ? (
          <ResponsiveSiteImage src={cfg.heroImage} priority sizes="(max-width: 760px) 100vw, 760px" alt={cfg.heroImageAlt || `Portrait of ${cfg.heroName || site.name}`} style={photoStyle} className="absolute inset-0 h-full w-full object-contain grayscale contrast-110" />
        ) : (
          <svg viewBox="0 0 400 520" role="img" aria-label="Portrait placeholder" className="absolute bottom-0 h-[85%] w-full text-ink/15">
            <circle cx="200" cy="170" r="95" fill="currentColor" />
            <path d="M30 520c0-120 80-190 170-190s170 70 170 190z" fill="currentColor" />
          </svg>
        )}
      </div>

      {/* Gradient: shaped like the reference. Strongest in the bottom-left corner, a second tone lower right,
          fading out about half way up. Colours come from the site theme (brand colour and its lighter tone). */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-[58%] bg-[radial-gradient(75%_85%_at_6%_100%,var(--glow-orange)_0%,color-mix(in_srgb,var(--glow-orange)_55%,transparent)_38%,transparent_78%),radial-gradient(60%_60%_at_90%_100%,var(--glow-pink)_0%,color-mix(in_srgb,var(--glow-pink)_50%,transparent)_40%,transparent_80%),radial-gradient(40%_45%_at_42%_100%,color-mix(in_srgb,var(--glow-orange)_70%,var(--glow-pink))_0%,transparent_75%)] opacity-90 blur-xl [mask-image:linear-gradient(to_top,#000_55%,transparent)]"
      />

      {/* Glass: frosted layer over the lowest part, so the name and photo melt into the glow */}
      <div
        aria-hidden="true"
        data-hero-glass="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[35] h-[34%] bg-white/5 backdrop-blur-md [mask-image:linear-gradient(to_top,#000_30%,transparent)]"
      />

      {/* Roles stay bottom-right; flow spacing prevents collisions with longer copy. */}
      <div className="public-hero-roles public-hero-role-flow relative z-40 ml-auto mt-auto [&_*]:!font-semibold">
        <HeroRoles roles={roles} />
      </div>
    </section>
  );
}

import { SiteText } from "@/components/edit/SiteText";
import { getSettings, type SettingsKey } from "@/lib/settings";
import { Reveal } from "@/components/ui/Reveal";
import { CountUp } from "@/components/ui/CountUp";

export async function About() {
  const cfg = await getSettings();
  const lead = cfg.aboutLead.trim();
  const rest = cfg.aboutRest.trim();
  const stats = [1, 2, 3, 4]
    .map((i) => ({
      value: cfg[`stat${i}Value` as SettingsKey],
      label: cfg[`stat${i}Label` as SettingsKey],
    }))
    .filter((s) => s.value && s.label);

  if (!lead && !rest && !stats.length) return null;
  return (
    <section aria-labelledby="about-heading" className="bg-[#eceef4]">
      <div className="mx-auto max-w-7xl px-5 py-8 md:px-8 md:py-10">
        <Reveal>
          <h2
            id="about-heading"
            className="text-2xl font-semibold tracking-tight md:text-3xl"
          ><SiteText name="copy_home_about_about_us" /></h2>

          <p className="mt-4 text-base leading-relaxed">
            {lead}
            {lead && rest ? " " : null}
            {rest && <span className="text-[#7a5c0f]">{rest}</span>}
          </p>

          {stats.length > 0 && (
            <dl className="mt-6 grid w-full grid-cols-2 gap-6 md:flex md:justify-between md:gap-10">
              {stats.map((s) => (
                <div key={s.label} className="flex flex-col">
                  <dt className="mt-1 text-xs text-muted md:text-sm">{s.label}</dt>
                  <dd className="order-first text-[length:clamp(1.6rem,3.2vw,2.8rem)] font-semibold leading-[1.12] tracking-[-0.04em]">
                    <CountUp value={s.value} />
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </Reveal>
      </div>
    </section>
  );
}

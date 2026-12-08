import { SiteText } from "@/components/edit/SiteText";
import { SmartIcon } from "@/components/icons/SmartIcon";
import { getSettings, type SettingsKey } from "@/lib/settings";
import { ResponsiveSiteImage } from "@/components/media/ResponsiveSiteImage";
import { Reveal } from "@/components/ui/Reveal";

export async function Method() {
  const cfg = await getSettings();
  const steps = [1, 2, 3]
    .map((i) => ({
      title: cfg[`step${i}Title` as SettingsKey],
      text: cfg[`step${i}Text` as SettingsKey],
      image: cfg[`step${i}Image` as SettingsKey],
    }))
    .filter((s) => s.title);

  if (!steps.length) return null;
  return (
    <section aria-labelledby="method-heading" className="mx-auto max-w-7xl px-5 py-16 md:px-8 md:py-22">
      <Reveal>
        <h2 id="method-heading" className="max-w-xl text-3xl font-semibold tracking-tight md:text-4xl">
          {cfg.methodName || "How I work"}
        </h2>
        <p className="mt-3 max-w-md text-muted"><SiteText name="copy_home_method_a_simple_three_step_approach_from_clear_positioning_to" /></p>
      </Reveal>
      <ol className="mt-10 grid gap-4 md:grid-cols-3">
        {steps.map((s, i) => (
          <li
            key={i}
            className="group flex flex-col rounded-panel bg-card p-3 transition duration-300 hover:-translate-y-1 hover:bg-brand/25 motion-reduce:hover:translate-y-0"
          >
            <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-card bg-[linear-gradient(135deg,var(--glow-orange),var(--glow-pink))]">
              {s.image ? (
                <ResponsiveSiteImage
                  src={s.image}
                  alt=""
                  sizes="(min-width: 768px) 33vw, 100vw"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <span aria-hidden="true" className="font-pixel text-7xl font-bold text-white/80">
                  {i + 1}
                </span>
              )}
            </div>
            <div className="min-w-0 p-4">
              <h3 className="flex items-center gap-2 text-xl font-semibold tracking-tight"><span data-icon-contrast="true" aria-hidden="true"><SmartIcon title={s.title} secondary={s.text} context="method" size={22}/></span>{s.title}</h3>
              <p className="mt-1 text-sm text-muted">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
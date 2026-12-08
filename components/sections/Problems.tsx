"use client";
import { useState } from "react";
import { SmartIcon } from "@/components/icons/SmartIcon";
import type { SmartIconFields } from "@/lib/smart-icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type ProblemCard = SmartIconFields & { title: string; text: string; icon: string; iconUrl?: string };

export type ProblemLabels = {
  heading: string;
  tabBusiness: string;
  tabStudents: string;
  ctaBusiness: string;
  ctaStudents: string;
};

export function Problems({
  items,
  labels,
}: {
  items: { business: ProblemCard[]; students: ProblemCard[] };
  labels: ProblemLabels;
}) {
  const tabs = [
    { id: "business", label: labels.tabBusiness, cta: { label: labels.ctaBusiness, href: "/contact", id: "problems-business" } },
    { id: "students", label: labels.tabStudents, cta: { label: labels.ctaStudents, href: "/training", id: "problems-students" } },
  ] as const;

  const [selected, setActive] = useState<(typeof tabs)[number]["id"]>("business");
  const available = tabs.filter(t => items[t.id].length > 0);
  const tab = available.find(t => t.id === selected) ?? available[0];
  if (!tab) return null;
  const active = tab.id;
  return (
    <section aria-labelledby="problems-heading" className="bg-white py-16 md:py-22">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 md:grid-cols-[1fr_1.4fr] md:px-8">
        <div>
          <h2 id="problems-heading" className="text-3xl font-semibold tracking-tight md:text-4xl">
            {labels.heading}
          </h2>
          <div role="tablist" aria-label="Audience" className="mt-6 inline-flex rounded-full bg-page p-1">
            {available.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                tabIndex={active===t.id?0:-1}
                onKeyDown={event=>{
                  const keys=['ArrowLeft','ArrowRight','Home','End'];if(!keys.includes(event.key))return;
                  event.preventDefault();const i=available.findIndex(item=>item.id===t.id);
                  const next=event.key==='Home'?0:event.key==='End'?available.length-1:(i+(event.key==='ArrowLeft'?-1:1)+available.length)%available.length;
                  setActive(available[next].id);event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
                }}
                id={`tab-${t.id}`}
                aria-selected={active === t.id}
                aria-controls="problems-panel"
                onMouseEnter={() => setActive(t.id)}
                onFocus={() => setActive(t.id)}
                onClick={() => setActive(t.id)}
                className={cn("rounded-full px-4 py-2 text-sm font-medium transition-colors", active === t.id ? "bg-ink text-white" : "text-muted hover:text-ink")}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="mt-8">
            <Button href={tab.cta.href} data-cta={tab.cta.id}>{tab.cta.label}</Button>
          </div>
        </div>
        <div id="problems-panel" role="tabpanel" tabIndex={0} aria-labelledby={`tab-${active}`}><ul className="grid gap-4 sm:grid-cols-2">
          {items[active].map((p, i) => {
            return (
              <li key={i} className="group rounded-card bg-page p-5 transition duration-300 hover:-translate-y-1 hover:bg-brand/25 motion-reduce:hover:translate-y-0">
                <span className="relative isolate grid h-10 w-10 place-items-center rounded-full bg-brand/10 text-brand transition-colors group-hover:bg-brand group-hover:text-white">
                  <SmartIcon title={p.title} secondary={p.text} context="problem" fields={p} size={20}/>
                </span>
                <h3 className="mt-6 font-semibold tracking-tight">{p.title}</h3>
                <p className="mt-1 text-sm text-muted">{p.text}</p>
              </li>
            );
          })}
        </ul></div>
      </div>
    </section>
  );
}
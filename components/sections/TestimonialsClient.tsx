"use client";
import { useSiteCopy, SiteText } from "@/components/edit/SiteText";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import TestimonialVideo from "./TestimonialVideo";
import { testimonialVideo } from "@/lib/testimonial-video";
import { Star, UserRound, X } from "@/components/icons/FilledIcons";
import styles from "./testimonial-marquee.module.css";

export type Testimonial = { id: string; quote: string; name: string; role?: string; kind: "client" | "student"; order?: number; image?: string; videoUrl?: string; videoLayout?: string; videoShape?: string; videoPoster?: string; rating?: number };
const tabs = [{ key: "client", label: "For Businesses" }, { key: "student", label: "For Students" }] as const;

function Rating({ rating }: { rating?: number }) {
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) return null;
  return <span role="img" aria-label={`${rating} out of 5 stars`} className={styles.rating}>{[1,2,3,4,5].map(n => <Star key={n} size={17} fill={n <= rating ? "currentColor" : "none"} className={n <= rating ? "" : styles.emptyStar} aria-hidden="true" />)}</span>;
}
function Identity({ item }: {item: Testimonial}) {
  return <div className={styles.identity}>
    {item.image ? <img src={item.image} alt="" width={52} height={52} loading="lazy" decoding="async" className={styles.avatar} /> : <span className={`${styles.avatar} ${styles.avatarFallback}`}><UserRound size={23} aria-hidden="true" /></span>}
    <div className="min-w-0"><p className={styles.name}>{item.name}</p>{item.role && <p className={styles.role}>{item.role}</p>}</div>
  </div>;
}
function ReviewCard({item, moving, onOpen}: {item: Testimonial; moving: boolean; onOpen: () => void}) {
  const video = !!testimonialVideo(item.videoUrl);
  return <li className={`${styles.card} ${moving ? styles.movingCard : ""}`} onClick={moving ? onOpen : undefined}>
    <Identity item={item}/>
    {item.quote && <blockquote className={styles.quote}>{item.quote}</blockquote>}
    <div className={styles.cardFoot}><Rating rating={item.rating}/>{moving ? <span className={styles.readLink}>{video ? "Watch video" : "Read review"} ↗</span> : <button type="button" className={styles.readLink} onClick={onOpen}>{video ? "Watch video" : "Read full review"} <span aria-hidden="true">↗</span><span className="sr-only"> from {item.name}</span></button>}</div>
  </li>;
}
function MarqueeRow({items, reverse, onOpen}: {items: Testimonial[]; reverse: boolean; onOpen: (item: Testimonial) => void}) {
  // Each group covers the bounded viewport at desktop and mobile widths; the second group is an exact copy.
  const repeat = Math.max(1, Math.ceil(6 / items.length));
  const group = Array.from({length:repeat},()=>items).flat();
  return <div className={styles.row} aria-hidden="true">
    <div className={`${styles.track} ${reverse ? styles.reverse : ""}`} style={{animationDuration:`${Math.max(42,group.length * 8)}s`}}>
      {[0,1].map(copy=><ul className={styles.group} key={copy}>{group.map((item,i)=><ReviewCard key={`${item.id}-${i}`} item={item} moving onOpen={()=>onOpen(item)}/>)}</ul>)}
    </div>
  </div>;
}

export function TestimonialMarqueeClient({items,videoLabel,pauseOnHover=false}: {items: Testimonial[]; videoLabel?:ReactNode; pauseOnHover?:boolean}) {
  const [staticView,setStaticView]=useState(false);
  const [reduced,setReduced]=useState(true);
  const [inView,setInView]=useState(false);
  const [active,setActive]=useState<Testimonial|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const root=useRef<HTMLDivElement>(null);
  const previousFocus=useRef<HTMLElement|null>(null);
  const heading=useId();
  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync=()=>setReduced(media.matches);
    sync();media.addEventListener('change',sync);
    return ()=>media.removeEventListener('change',sync);
  },[]);
  useEffect(()=>{if(active && dialog.current && !dialog.current.open)dialog.current.showModal();},[active]);
  useEffect(()=>{const node=root.current;if(!node||!('IntersectionObserver' in window)){setInView(true);return;}const observer=new IntersectionObserver(entries=>setInView(entries.some(e=>e.isIntersecting)),{rootMargin:'100px'});observer.observe(node);return()=>observer.disconnect();},[items.length]);
  const sorted=useMemo(()=>[...items].sort((a,b)=>(a.order??0)-(b.order??0)),[items]);
  const top=sorted.filter((_,i)=>i%2===0),bottom=sorted.filter((_,i)=>i%2===1);
  const moving=sorted.length>=2 && !staticView && !reduced;
  function open(item:Testimonial){previousFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null;setActive(item);}
  function close(){dialog.current?.close();}
  if(!sorted.length)return null;
  return <div ref={root} tabIndex={-1} className={styles.marquee} data-hover-pause={pauseOnHover?"true":"false"} data-in-view={inView?"true":"false"} data-static={moving?"false":"true"} data-dialog={active?"true":"false"}>
    {sorted.length>=2&&!reduced&&<button type="button" className={styles.keyboardToggle} onClick={()=>setStaticView(v=>!v)} aria-pressed={staticView}>{staticView?"Resume animation":"Pause animation"}</button>}
    {moving ? <div className={styles.animated}>
      <MarqueeRow items={top} reverse onOpen={open}/>
      <MarqueeRow items={bottom} reverse={false} onOpen={open}/>
    </div> : <ul className={styles.staticGrid} aria-label="Testimonials">{sorted.map(item=><ReviewCard key={item.id} item={item} moving={false} onOpen={()=>open(item)}/>)}</ul>}
    {moving&&<p className="sr-only">Keyboard users can focus the pause animation control to browse all testimonials without motion.</p>}
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={heading} onClick={e=>{if(e.target===e.currentTarget)close();}} onClose={()=>{setActive(null);const target=previousFocus.current;if(target?.isConnected && target!==document.body)target.focus();else root.current?.focus({preventScroll:true});}}>
      {active&&<div className={styles.dialogInner}><header className={styles.dialogHeader}><h2 id={heading} className="text-lg font-semibold">Testimonial</h2><button type="button" autoFocus aria-label="Close testimonial" className={styles.close} onClick={close}><X size={21} aria-hidden="true"/></button></header><Identity item={active}/>{active.quote&&<blockquote className={styles.fullQuote}>{active.quote}</blockquote>}<Rating rating={active.rating}/><TestimonialVideo {...active}>{videoLabel??<SiteText name="copy_home_testimonials_watch_testimonial"/>}</TestimonialVideo></div>}
    </dialog>
  </div>;
}

export default function TestimonialsClient({items,pauseOnHover=false}: {items: Testimonial[]; pauseOnHover?:boolean}) {
  const copy=useSiteCopy();
  const available=tabs.filter(t=>items.some(i=>i.kind===t.key));
  const [selected,setSelected]=useState<"client"|"student">("client");
  const active=available.some(t=>t.key===selected)?selected:available[0]?.key;
  if(!active)return null;
  const current=items.filter(i=>i.kind===active);
  return <section id="testimonials" aria-labelledby="testimonials-heading" className={styles.section}>
    <header className={styles.header}>
      <p className="text-xs font-semibold uppercase tracking-widest text-brand-dark"><SiteText name="copy_home_testimonials_testimonials"/></p>
      <h2 id="testimonials-heading" className="mt-3 text-3xl font-semibold tracking-tight text-ink md:text-5xl"><SiteText name="copy_home_testimonials_what_people_say_about_me"/></h2>
      {available.length>1&&<div role="group" aria-label="Testimonial audience" className="mt-6 inline-flex max-w-full flex-wrap justify-center rounded-full bg-card p-1">
        {available.map(t=><button key={t.key} type="button" aria-pressed={active===t.key} onClick={()=>setSelected(t.key)} className={`min-h-11 rounded-full px-5 py-2 text-sm font-medium transition-colors ${active===t.key?"bg-ink text-white":"text-muted hover:text-ink"}`}>{copy[t.key==="client"?"copy_home_testimonials_client":"copy_home_testimonials_student"]}</button>)}
      </div>}
    </header>
    <TestimonialMarqueeClient key={active} items={current} pauseOnHover={pauseOnHover}/>
    <div className="mt-7 text-center"><Link href="/testimonials" className="inline-flex rounded-full border border-brand-dark px-5 py-3 text-sm font-semibold text-brand-dark transition hover:bg-brand/10">Leave a testimonial</Link></div>
  </section>;
}

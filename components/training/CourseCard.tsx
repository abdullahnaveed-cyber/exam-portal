"use client";

import { SiteText } from "@/components/edit/SiteText";
import Link from "next/link";
import { useRef, useState } from "react";
import { SmartIcon } from "@/components/icons/SmartIcon";
import type { SmartIconFields } from "@/lib/smart-icons";
import { X } from "@/components/icons/FilledIcons";
import type { Course } from "@/data/courses";
import { CourseEnquiryForm } from "./CourseEnquiryForm";

export type CourseCardData = SmartIconFields & Pick<Course, "slug" | "title" | "summary" | "duration" | "image" | "admissionOpen">;

export function CourseCard({ course }: { course: CourseCardData }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [formVisible, setFormVisible] = useState(false);
  const [failedImage, setFailedImage] = useState<string | undefined>();
  const cover = course.image && course.image !== failedImage ? course.image : undefined;
  const detailHref = "/training/" + encodeURIComponent(course.slug);

  function openEnquiry() {
    setFormVisible(true);
    dialog.current?.showModal();
  }

  return (
    <article data-public-card="course" className="group flex h-full min-w-0 flex-col rounded-panel bg-card">
      <div className="relative">
        <Link href={detailHref} aria-label={"View " + course.title + " course details"} className="block">
          <div className="site-card-media mb-4 aspect-[4/3] w-full overflow-hidden rounded-card bg-page">
            {cover ? <img src={cover} alt="" width={400} height={300} loading="lazy" decoding="async" onError={() => setFailedImage(cover)} className="h-full w-full object-cover" /> : <div aria-hidden="true" className="grid h-full place-items-center bg-brand/10 text-brand"><SmartIcon title={course.title} secondary={course.summary} context="course" fields={course} size={52}/></div>}
          </div>
          <h3 className="site-card-heading flex items-start gap-2 text-lg font-semibold leading-snug tracking-tight"><span data-icon-contrast="true" aria-hidden="true"><SmartIcon title={course.title} secondary={course.summary} context="course" fields={course} size={21}/></span><span className="min-w-0">{course.title}</span></h3>
        </Link>
        {course.admissionOpen && (
          <span className="absolute right-2 top-2 flex overflow-hidden rounded-full text-[10px] font-bold uppercase tracking-wide">
            <span className="bg-[#1a1d21] px-2.5 py-1 text-white"><SiteText name="copy_training_course_card_admission" /></span>
            <span className="bg-brand px-2.5 py-1 text-[#1a1d21]"><SiteText name="copy_training_course_card_open" /></span>
          </span>
        )}
      </div>
      <p className="site-card-copy mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{course.summary}</p>
      {course.duration && <p className="mt-auto pt-4 text-xs font-medium uppercase tracking-wide text-muted"><SiteText name="copy_training_course_card_duration" />{" "}{course.duration}</p>}
      <div className={course.duration ? "mt-4 flex flex-wrap gap-2" : "mt-auto flex flex-wrap gap-2 pt-4"}>
        <Link href={detailHref} data-cta={"course-details-" + course.slug} className="inline-flex items-center justify-center rounded-full bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-brand/30"><SiteText name="copy_training_course_card_view_details" /></Link>
        <button type="button" onClick={openEnquiry} data-cta={"course-enquire-" + course.slug} className="inline-flex items-center justify-center rounded-full bg-brand px-4 py-2.5 text-sm font-medium text-ink hover:bg-brand-dark hover:text-white"><SiteText name="copy_training_course_card_enquire_now" /></button>
      </div>
      <dialog ref={dialog} onClose={() => setFormVisible(false)} aria-label={"Enquire about " + course.title} className="m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-[460px] overflow-y-auto rounded-panel bg-card p-6 text-ink shadow-xl backdrop:bg-black/60">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div><h2 className="text-xl font-semibold"><SiteText name="copy_training_course_card_course_enquiry" /></h2><p className="mt-1 text-sm text-muted"><SiteText name="copy_training_course_card_share_your_details_and_we_will_get_back_to_you" /></p></div>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close enquiry form" className="rounded-full p-2 hover:bg-white"><X size={20} /></button>
        </div>
        {formVisible && <CourseEnquiryForm course={{slug:course.slug,title:course.title}} />}
      </dialog>
    </article>
  );
}

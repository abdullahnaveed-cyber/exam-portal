import { getPublicEntity } from "@/lib/public-entity";
import { PublicGeoSection } from "@/components/seo/PublicGeoSection";
import type { Metadata } from "next";
import { Fragment, Suspense, type ReactNode } from "react";
import { Reveal } from "@/components/ui/Reveal";
import { buildPageMetadata } from "@/lib/page-seo";
import { Hero } from "@/components/sections/Hero";
import { PathSelector } from "@/components/sections/PathSelector";
import { About } from "@/components/sections/About";
import { ProofStrip } from "@/components/sections/ProofStrip";
import { Problems } from "@/components/sections/Problems";
import { Method } from "@/components/sections/Method";
import { WorkCourses } from "@/components/sections/WorkCourses";
import Testimonials from "@/components/sections/Testimonials";
import { GuideCta } from "@/components/sections/GuideCta";
import { Faq } from "@/components/sections/Faq";
import { JsonLd } from "@/components/JsonLd";
import { faqLd, siteGraphFromSettings } from "@/lib/jsonld";
import { getAudienceTestimonials, getHomeCourseCards, getFaqs, getProblems, getServices, getWork } from "@/lib/content";
import { getSettings } from "@/lib/settings";
import { getHomeLayout, type SectionKey } from "@/lib/home-layout";
import { InsightsPreview } from "@/components/sections/InsightsPreview";
import { ActivitiesPreview } from "@/components/activities/ActivitiesPreview";
import { buildProblemItems } from "@/lib/problems";
export async function generateMetadata(): Promise<Metadata> { return buildPageMetadata("home"); }
export const revalidate = 60;
async function HomeEntity(){ const [cfg,entity]=await Promise.all([getSettings(),getPublicEntity()]);return <JsonLd data={siteGraphFromSettings(cfg,entity)}/>; }
async function HomeProblems(){const [problemItems,cfg]=await Promise.all([getProblems(),getSettings()]);return <Problems items={buildProblemItems(problemItems,cfg)} labels={{heading:cfg.problemsHeading,tabBusiness:cfg.problemsTabBusiness,tabStudents:cfg.problemsTabStudents,ctaBusiness:cfg.problemsCtaBusiness,ctaStudents:cfg.problemsCtaStudents}}/>;}
async function HomeWork(){const [courses,work,cfg]=await Promise.all([getHomeCourseCards(),getWork(),getSettings()]);const services=work.some(w=>!w.hideOnHome&&w.title.trim())?[]:await getServices("workWithMe");return <WorkCourses courses={courses} work={work} services={services} labels={{work:cfg.workHeading,courses:cfg.coursesHeading,cta:cfg.coursesCta}}/>;}
async function HomeTestimonials(){const t=await getAudienceTestimonials();return <Testimonials items={[...t.client.map((item,i)=>({...item,id:`client-${i}`,kind:"client" as const})),...t.student.map((item,i)=>({...item,id:`student-${i}`,kind:"student" as const}))]}/>;}
async function HomeFaq(){const [items,cfg]=await Promise.all([getFaqs("home"),getSettings()]);return <>{items.length>0&&<JsonLd data={faqLd(items)}/>}<Faq items={items} labels={{heading:cfg.faqHeading,subheading:cfg.faqSubheading,cta:cfg.faqCta}}/></>;}
export default async function Home(){
 const layout=await getHomeLayout();
 const sections:Record<SectionKey,ReactNode>={hero:<Hero/>,path:<PathSelector/>,about:<About/>,proof:<ProofStrip/>,problems:<HomeProblems/>,method:<Method/>,work:<HomeWork/>,activities:<ActivitiesPreview/>,testimonials:<HomeTestimonials/>,insights:<InsightsPreview/>,guide:<GuideCta/>,faq:<HomeFaq/>};
 return <><Suspense fallback={null}><HomeEntity/></Suspense>{layout.filter(s=>s.visible).map((s,index)=>{const content=s.key==='hero'||s.key==='testimonials'?sections[s.key]:<Reveal>{sections[s.key]}</Reveal>;return index===0||s.key==='hero'?<Fragment key={s.key}>{content}</Fragment>:<Suspense key={s.key} fallback={null}>{content}</Suspense>;})}<Suspense fallback={null}><PublicGeoSection pageKey="home"/></Suspense></>;
}

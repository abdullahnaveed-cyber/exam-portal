import { cache } from "react";
import { readSeoFields } from "./seo-fields";
import { readIconFields, type SmartIconFields } from "./smart-icons";
// Public content readers. Only public records saved in Firestore are returned.
import { courseImageSource, publicCourseVisible } from "./course-image-policy";
import type { DocumentData } from "firebase-admin/firestore";
import { adminDb, firebaseConfigured } from "./firebase-admin";
import { slugify } from "./slug";
import { faqQuestionKey } from "./faq-import";
import type { Course } from "@/data/courses";
import type { Testimonial } from "@/data/testimonials";
import type { Batch } from "@/data/batches";
import type { WorkItem } from "@/data/work";
import type { Faq } from "@/data/faqs";
import type { Service, ServiceDetail } from "@/data/services";
import { servicePath, serviceRouteId } from "./service-path";
import { parseServiceAnswers, serviceReferences } from "./service-answers";
import { safeCardImage, safeLink, mergeAffiliations, type Affiliation } from "./home-content";
import type { ProblemItems } from "./problems";
import { testimonialVideo, videoLayout, videoShape } from "./testimonial-video";
import { testimonialStatus } from "./testimonial-visibility";

const str = (v: unknown) => (typeof v === "string" ? v : "");

// Project only the fields each list reader uses. Keep legacy records without order fields.
const serviceFields = ['title','text','description','slug','iconMode','iconName','iconUrl','icon','seoTitle','seoDescription','showConsulting','showWorkWithMe','publishDetail'];
const faqFields = ['q','a','showHome','showConsulting','showTraining'];
const projectedFields:Record<string,string[]> = {
 testimonials:['quote','name','role','audience','showConsulting','image','videoUrl','videoLayout','videoShape','videoPoster','hidden','rating'],
 batches:['course','start','notes'], work:['title','client','summary','href','image','category','challenge','strategy','execution','results','hideOnHome','seoTitle','seoDescription'],
 affiliations:['name','status','logo','href','hidden'],faqs:faqFields,seoFaqs:['q','a'],
 problems:['title','text','icon','iconMode','iconName','iconUrl','forBusiness','forStudents'],services:serviceFields,
};
const serviceDetailFields=[...serviceFields,'overview','audience','deliverables','process','image','imageAlt','noindex','expertInsight','keyTakeaways','serviceReferences','serviceAnswers'];
async function read<T>(name: string, map: (d: DocumentData, id: string) => T, fields=projectedFields[name], flag?:string): Promise<T[] | null> {
  if (!firebaseConfigured) return null;
  try {
    const col=adminDb().collection(name);
    const query=flag?col.where(flag,"==",true):col;
    const snap = await (fields?query.select(...new Set([...fields,"order"])):query).get();
    if (snap.empty) return null;
    return snap.docs
      .map((doc) => ({ o: typeof doc.data().order === "number" ? doc.data().order : 0, v: map(doc.data(), doc.id) }))
      .sort((a, b) => a.o - b.o)
      .map((x) => x.v);
  } catch (err) {
    console.error(`read ${name} failed`, err);
    return null;
  }
}
const courseSlug = (d:DocumentData,id:string) => str(d.slug) || slugify(str(d.title)) || id;
const courseVisible = publicCourseVisible;
// Explicit public allowlist: never return the private topics field, even on detail pages.
function mapCourse(d:DocumentData,id:string,includeBody=false):Course {
  return { ...readIconFields(d), ...readSeoFields(d), slug: courseSlug(d,id),
    title: str(d.title), summary: str(d.summary), duration: str(d.duration),
    image: courseImageSource(id,d.image), overview: str(d.overview) || undefined, audience: str(d.audience) || undefined,
    outcomes: str(d.outcomes).split("\n").map((t) => t.trim()).filter(Boolean), delivery: str(d.delivery) || undefined, admissionOpen: d.admissionOpen === true,
    ...(includeBody?{richBody:str(d.richBody)||undefined}:{}) };
}
export const getCourses = cache(async (): Promise<Course[]> => {
  if(!firebaseConfigured)return [];
  try {
    // No topics, rich body or unrelated private fields are loaded for catalogue listings.
    const snap=await adminDb().collection('courses').select('title','slug','summary','duration','image','overview','audience','outcomes','delivery','admissionOpen','iconMode','iconName','iconUrl','seoTitle','seoDescription','order','hidden','published','visible').get();
    return snap.docs.filter(doc=>courseVisible(doc.data())).sort((a,b)=>(Number(a.data().order)||0)-(Number(b.data().order)||0)).map(doc=>mapCourse(doc.data(),doc.id));
  } catch(err){console.error('Course catalogue read failed',err);return [];}
});
// Homepage is a preview. Keep the complete catalogue and detail readers unchanged.
function homeCourseCard(course:Course){const {slug,title,summary,duration,image,admissionOpen,iconMode,iconName,iconUrl}=course;return {slug,title,summary,duration,image,admissionOpen,iconMode,iconName,iconUrl};}
export const getHomeCourseCards = cache(async () => {
  if(!firebaseConfigured)return [];
  try {
    const db=adminDb(), col=db.collection('courses');
    const list=await col.select('title','slug','order','hidden','published','visible').get();
    const ids=list.docs.filter(doc=>courseVisible(doc.data())&&str(doc.data().title).trim()).sort((a,b)=>(Number(a.data().order)||0)-(Number(b.data().order)||0)).slice(0,6).map(doc=>doc.ref);
    if(!ids.length)return [];
    const docs=await db.getAll(...ids,{fieldMask:['title','slug','summary','duration','image','admissionOpen','iconMode','iconName','iconUrl','hidden','published','visible']});
    const byId=new Map(docs.map(doc=>[doc.id,doc]));
    return ids.flatMap(ref=>{const doc=byId.get(ref.id),d=doc?.data();if(!doc||!d||!courseVisible(d)||!str(d.title).trim())return [];return [homeCourseCard(mapCourse(d,doc.id))];});
  }catch(err){console.error('Home course preview read failed; using catalogue fallback',err);return (await getCourses()).filter(c=>c.title.trim()).slice(0,6).map(homeCourseCard);}
});
export const getCourse = cache(async (slug: string): Promise<Course | undefined> => {
  if(!firebaseConfigured||!slug||slug.length>120)return undefined;
  try{
    const col=adminDb().collection('courses');
    const exact=await col.where('slug','==',slug).get();
    if(!exact.empty){
      const doc=exact.docs.filter(d=>courseVisible(d.data())).sort((a,b)=>(Number(a.data().order)||0)-(Number(b.data().order)||0))[0];
      return doc?mapCourse(doc.data(),doc.id,true):undefined;
    }
    // Legacy records may have no saved slug. Read only identity metadata in that case.
    const legacy=await col.select('slug','title','order','hidden','published','visible').get();
    const match=legacy.docs.filter(d=>courseVisible(d.data())&&courseSlug(d.data(),d.id)===slug).sort((a,b)=>(Number(a.data().order)||0)-(Number(b.data().order)||0))[0];
    if(!match)return undefined;
    const doc=await col.doc(match.id).get(), data=doc.data();
    return data&&courseVisible(data)&&courseSlug(data,doc.id)===slug?mapCourse(data,doc.id,true):undefined;
  }catch(err){console.error('Course detail read failed',err);return undefined;}
});
export async function getTestimonials(): Promise<Testimonial[]> {return (await read<Testimonial>("testimonials", (d) => ({ quote: str(d.quote), name: str(d.name), role: str(d.role) }))) ?? [];}
export async function getBatches(): Promise<Batch[]> {return (await read<Batch>("batches", (d) => ({ course: str(d.course), start: str(d.start), notes: str(d.notes) }))) ?? [];}
function mapWork(d: DocumentData, id: string,includeBody=false): WorkItem {
  return { ...readSeoFields(d), id, title: str(d.title), client: str(d.client), summary: str(d.summary), href: safeLink(d.href), image: safeCardImage(d.image),
    category: str(d.category), challenge: str(d.challenge), strategy: str(d.strategy), execution: str(d.execution), results: str(d.results), hideOnHome: d.hideOnHome === true, ...(includeBody?{richBody:str(d.richBody)||undefined}:{}) };
}
export async function getWork(): Promise<WorkItem[]> {return ((await read<WorkItem>("work", mapWork)) ?? []).filter(w => w.title.trim());}
export async function getWorkItem(id: string): Promise<WorkItem | undefined> {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return undefined;
  if (!firebaseConfigured) return undefined;
  try {const doc = await adminDb().collection("work").doc(id).get();const data = doc.data();return data && str(data.title).trim() ? mapWork(data, id,true) : undefined;}
  catch (err) { console.error("work detail read failed", err); return undefined; }
}
export async function getAffiliations(): Promise<Affiliation[]> {
  const saved = await read<Affiliation>("affiliations", d => ({ name: str(d.name).trim(), status: d.status === "past" ? "past" : "current", logo: safeCardImage(d.logo), href: safeLink(d.href), hidden: d.hidden === true }));
  return mergeAffiliations([], saved ?? []);
}
export async function getFaqs(page: "home" | "consulting" | "training"): Promise<Faq[]> {
  const all = (await read<Faq>("faqs", (d) => ({q: str(d.q), a: str(d.a), home: d.showHome === true, consulting: d.showConsulting === true, training: d.showTraining === true,}),faqFields,({home:"showHome",consulting:"showConsulting",training:"showTraining"})[page])) ?? [];
  return all.filter((f) => f[page]);
}
function mapService(d: DocumentData, id: string): Service {
  return {id, title: str(d.title), text: str(d.text) || str(d.description), ...readIconFields(d), ...readSeoFields(d), icon: str(d.icon) || null,
    consulting: d.showConsulting === true, workWithMe: d.showWorkWithMe === true,
    detailPath: d.publishDetail === true && str(d.title).trim() ? servicePath(id,d.slug) || undefined : undefined};
}
function mapServiceDetail(d: DocumentData,id:string,includeBody=false): ServiceDetail | null {
  const service=mapService(d,id);
  if(!service.detailPath) return null;
  return {...service,id,detailPath:service.detailPath,overview:str(d.overview),audience:str(d.audience),deliverables:str(d.deliverables).split("\n").map(t=>t.trim()).filter(Boolean),process:str(d.process),image:safeCardImage(d.image),imageAlt:str(d.imageAlt),noindex:d.noindex===true,expertInsight:str(d.expertInsight),keyTakeaways:str(d.keyTakeaways).split("\n").map(v=>v.trim()).filter(Boolean),references:serviceReferences(d.serviceReferences),answers:parseServiceAnswers(d.serviceAnswers).items,...(includeBody?{richBody:str(d.richBody)||undefined}:{})};
}
export async function getServices(page: "consulting" | "workWithMe"): Promise<Service[]> {return ((await read<Service>("services",mapService,serviceFields,page==="consulting"?"showConsulting":"showWorkWithMe")) ?? []).filter(s=>s[page]);}
export async function getServicePages(): Promise<ServiceDetail[]> {return ((await read<ServiceDetail|null>("services",mapServiceDetail,serviceDetailFields,"publishDetail")) ?? []).filter((s):s is ServiceDetail=>s!==null);}
export async function getServicePage(handle:string): Promise<ServiceDetail | null> {
  const id=serviceRouteId(handle);if(!id||!firebaseConfigured)return null;
  try {const doc=await adminDb().collection("services").doc(id).get();const data=doc.data();return data?mapServiceDetail(data,id,true):null;}
  catch(err){console.error("Service detail read failed",err);return null;}
}
export type ProblemCard = SmartIconFields & { title: string; text: string; icon: string; iconUrl?: string };
export async function getProblems(): Promise<ProblemItems> {
  const all = await read<ProblemCard & { business: boolean; students: boolean }>("problems", (d) => ({title: str(d.title),text: str(d.text),icon: str(d.icon) || "target",...readIconFields(d),business: d.forBusiness === true,students: d.forStudents === true,}));
  if (!all) return { business: [], students: [], source: "fallback" };
  return {business: all.filter((p) => p.business),students: all.filter((p) => p.students),source: "firestore",};
}
export async function getAllFaqs(): Promise<Faq[]> {
  const all = (await read<Faq>("faqs", (d) => ({q: str(d.q), a: str(d.a), home: d.showHome === true, consulting: d.showConsulting === true, training: d.showTraining === true,}))) ?? [];
  return all ?? [];
}
export async function getAudienceTestimonials(): Promise<{ client: Testimonial[]; student: Testimonial[] }> {
  const all = ((await read<Testimonial & { hidden?: boolean }>("testimonials", (d) => ({
    quote: str(d.quote), name: str(d.name), role: str(d.role), audience: d.audience === "student" ? "student" : "client", showConsulting: d.showConsulting === true,
    image: safeCardImage(d.image), videoUrl: testimonialVideo(d.videoUrl)?.href, videoLayout: videoLayout(d.videoLayout), videoShape: videoShape(d.videoShape), videoPoster: safeCardImage(d.videoPoster), order: typeof d.order === "number" ? d.order : 0, hidden: d.hidden === true,
    rating: (typeof d.rating === "number" || typeof d.rating === "string") && [1, 2, 3, 4, 5].includes(Number(d.rating)) ? Number(d.rating) : undefined,
  }))) ?? []).filter(t => testimonialStatus(t) === "visible");
  return { client: all.filter((x) => x.audience === "client"), student: all.filter((x) => x.audience === "student") };
}
// SEO-only FAQs never enter the homepage/training/consulting or chatbot readers.
export async function getSeoFaqs(): Promise<Faq[]> {
  const [regular, imported] = await Promise.all([getAllFaqs(), read<Faq>("seoFaqs", (d) => ({ q: str(d.q), a: str(d.a) }))]);
  const seen = new Set<string>();
  return [...regular, ...(imported ?? [])].filter((f) => {const key = faqQuestionKey(f.q);if (!key || !f.a.trim() || seen.has(key)) return false;seen.add(key);return true;});
}

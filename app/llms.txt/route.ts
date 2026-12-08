import { NOINDEX, SITE_URL, site } from "@/data/site";
import { getSettings } from "@/lib/settings";
import { getCourses, getServices, getServicePages } from "@/lib/content";
import { getRoles } from "@/lib/roles";
import { getPage } from "@/lib/pages";
import { pageNoindex } from "@/lib/page-seo";
import { firebaseConfigured } from "@/lib/firebase-admin";
import { getRedirectRules } from "@/lib/url-redirect-store";
import { getPublicStudentProjects } from "@/lib/student-portfolio";
import { discoveryText, uniqueServices } from '@/lib/discovery-policy';
export const dynamic = "force-dynamic";
const line=discoveryText;
export async function GET() {
  if (NOINDEX) return new Response("Not available", { status: 404, headers:{'Cache-Control':'no-store'} });
  const [cfg, courses, consulting, work, roles, visibility, servicePages] = await Promise.all([
    getSettings(), getCourses(), getServices("consulting"), getServices("workWithMe"), getRoles(),
    Promise.all(["about", "consulting", "training", "work-with-me", "blog", "contact"].map(async key => [key, (await getPage(key))?.visible !== false && !(await pageNoindex(key))] as const)),
    getServicePages(),
  ]);
  const visible = new Map(visibility);
  const redirects=new Set(firebaseConfigured&&process.env.URL_REDIRECTS_DISABLED!=="true"?(await getRedirectRules()).filter(r=>r.enabled).map(r=>r.from):[]);
  const parts = [`# ${line(cfg.heroName || site.name)}`];
  const intro = [cfg.aboutLead, cfg.aboutRest].map(line).filter(Boolean).join(" ");
  if (intro && !(await pageNoindex("home"))) parts.push(`> ${intro}`);
  const roleItems = [...roles.current, ...roles.past].map(r => line([r.role, r.org].filter(Boolean).join(" — "))).filter(Boolean);
  if (visible.get("about") && !redirects.has('/about') && roleItems.length) parts.push("## Experience\n" + roleItems.map(r => `- ${r}`).join("\n"));
  const services = uniqueServices([...(visible.get("consulting")&&!redirects.has('/consulting') ? consulting : []), ...(visible.get("work-with-me")&&!redirects.has('/work-with-me') ? work : [])]);
  if (services.length) parts.push("## Services\n" + services.map(s => `- ${line(s.title)}: ${line(s.text)}`).join("\n"));
  const indexable = servicePages.filter(s => !s.noindex && !redirects.has(s.detailPath));
  if (indexable.length) parts.push("## Service details\n" + indexable.map(s=>`- [${line(s.title)}](${SITE_URL}${s.detailPath})`).join("\n"));
  const listedCourses=courses.filter(c=>!redirects.has(`/training/${encodeURIComponent(c.slug)}`));
  if (visible.get("training") && !redirects.has('/training')) {
    if(listedCourses.length)parts.push("## Courses\n" + listedCourses.map(c => `- ${line(c.title)}: ${line(c.summary)} (${SITE_URL}/training/${encodeURIComponent(c.slug)})`).join("\n"));
    const projects=await getPublicStudentProjects();
    // Only already-public, consented projects. No extra student identity fields exported here.
    if(projects.length&&!redirects.has('/student-portfolio')){
      const links=projects.filter(p=>!redirects.has(`/student-portfolio/${encodeURIComponent(p.id)}`)).map(p=>`- [${line(p.title)}](${SITE_URL}/student-portfolio/${encodeURIComponent(p.id)})`);
      parts.push(['## Student portfolio',`- [Student portfolio showcase](${SITE_URL}/student-portfolio)`,...links].join('\n'));
    }
  }
  parts.push(`## Public URL inventory\n- [XML sitemap](${SITE_URL}/sitemap.xml)\n- [Crawler policy](${SITE_URL}/robots.txt)`);
  parts.push("## Key pages\n" + visibility.filter(([key,v])=>v&&!redirects.has(`/${key}`)).map(([k])=>`- ${SITE_URL}/${k}`).join("\n"));
  return new Response(parts.join("\n\n") + "\n", { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

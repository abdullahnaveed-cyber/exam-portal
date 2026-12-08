import {MotionRulesEditor} from '@/components/admin/MotionRulesEditor';
import {FieldValue} from 'firebase-admin/firestore';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import Link from 'next/link';
import {requireAdmin} from '@/lib/admin-auth';
import {adminDb} from '@/lib/firebase-admin';
import {readSiteMotion,SITE_MOTION_DOC} from '@/lib/site-motion';
import {motionPresets,motionSpeeds,parseSiteMotionForm} from '@/lib/site-motion-policy';
import {PageHeader,Card,CardHeader,Notice,btnDark,btnLight,input} from '@/components/admin/ui';

const path='/admin/settings/animations';
async function saveMotion(fd:FormData){
  'use server';
  await requireAdmin();
  const settings=parseSiteMotionForm(fd);
  if(!settings)redirect(`${path}?error=invalid`);
  try{await adminDb().collection('settings').doc(SITE_MOTION_DOC).set({...settings,updatedAt:FieldValue.serverTimestamp()},{merge:true});}
  catch(error){console.error('Could not save animation settings',error);redirect(`${path}?error=save`);}
  revalidatePath('/','layout');
  redirect(`${path}?saved=1`);
}
const controls: {key:'enabled'|'hero'|'reveal'|'stagger'|'hover';title:string;description:string}[]=[
  {key:'enabled',title:'Enable public site animations',description:'Master switch for this new motion system. Turn it off to remove these effects everywhere.'},
  {key:'hero',title:'Hero entrance',description:'Short visible entrance for secondary hero copy and actions. The primary heading and portrait stay immediately visible for performance. Saved image positioning remains intact.'},
  {key:'reveal',title:'Scroll reveal',description:'Reveal headings and cards when they scroll into view. Initially visible content is not replayed or hidden.'},
  {key:'stagger',title:'Staggered entrances',description:'Introduce short, capped delays between elements entering together.'},
  {key:'hover',title:'Hover & press interactions',description:'Layered card hover, soft shadows and CTA press feedback on supported pointer devices.'},
];
function Switch({setting,checked}:{setting:typeof controls[number];checked:boolean}){
  return <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-[#e5e5e8] bg-white p-4"><span className="min-w-0"><span className="block text-sm font-semibold text-[#1a1d21]">{setting.title}</span><span className="mt-1 block text-xs leading-relaxed text-[#616161]">{setting.description}</span></span><span className="relative inline-flex shrink-0 items-center"><input type="checkbox" name={setting.key} value="on" defaultChecked={checked} className="peer sr-only"/><span aria-hidden="true" className="h-7 w-12 rounded-full bg-[#a3a3a3] transition-colors peer-checked:bg-[#267447] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#267447]"/><span aria-hidden="true" className="pointer-events-none absolute left-1 h-5 w-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5"/></span></label>;
}
export default async function AnimationStudioPage({searchParams}:{searchParams:Promise<{saved?:string;error?:string}>}){
  await requireAdmin();
  const [settings,status]=await Promise.all([readSiteMotion(),searchParams]);
  const label=(v:string)=>v.charAt(0).toUpperCase()+v.slice(1);
  return <><PageHeader title="Animation Studio" crumb={{label:'Site settings',href:'/admin/settings'}} actions={<a href="/" target="_blank" rel="noopener noreferrer" className={btnLight}>View website</a>}/>
    {status.saved&&<Notice kind="success">Animation settings saved. Refresh the public website to see the changes.</Notice>}
    {status.error&&<Notice kind="error">{status.error==='invalid'?'Invalid animation settings.':'Could not save animation settings. Please retry.'}</Notice>}
    <form action={saveMotion} className="space-y-5">
      <Card><CardHeader title="Global motion controls"/><div className="space-y-3 p-4 sm:p-5">{controls.map(setting=><Switch key={setting.key} setting={setting} checked={settings[setting.key]}/>)}</div></Card>
      <Card><CardHeader title="Motion style & timing"/><div className="grid gap-5 p-4 sm:grid-cols-2 sm:p-5"><div><label htmlFor="motion-preset" className="mb-1.5 block text-sm font-medium">Intensity</label><select id="motion-preset" name="preset" defaultValue={settings.preset} className={input}>{motionPresets.map(v=><option key={v} value={v}>{label(v)}</option>)}</select><p className="mt-1.5 text-xs text-[#616161]">Controls entrance travel, opacity and scale. Expressive gives the strongest motion; mobile movement stays shorter.</p></div><div><label htmlFor="motion-speed" className="mb-1.5 block text-sm font-medium">Entrance speed</label><select id="motion-speed" name="speed" defaultValue={settings.speed} className={input}>{motionSpeeds.map(v=><option key={v} value={v}>{label(v)}</option>)}</select><p className="mt-1.5 text-xs text-[#616161]">Fast 450 ms · Normal 720 ms · Slow 980 ms.</p></div></div></Card>
      <MotionRulesEditor settings={settings}/>
      <Card className="p-5"><h2 className="text-sm font-semibold">Independent motion systems</h2><p className="mt-2 text-sm leading-relaxed text-[#616161]">The existing testimonial marquee, footer marquee, menus and Icon Studio effects are not changed by this master switch. The new system respects reduced-motion preferences and does not animate admin forms.</p><div className="mt-3 flex flex-wrap gap-3"><Link className="text-sm font-medium underline" href="/admin/content/testimonials">Testimonial settings</Link><Link className="text-sm font-medium underline" href="/admin/settings/icons">Icon Studio</Link></div></Card>
      <div className="flex justify-end"><button type="submit" className={btnDark}>Save animation settings</button></div>
    </form></>;
}

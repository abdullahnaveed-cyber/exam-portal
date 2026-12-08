"use client";
import {useEffect,useRef,useState,type ReactNode,type SVGProps} from 'react';
type Props=Omit<SVGProps<SVGSVGElement>,'children'> & {asset:string;fallback:ReactNode;label?:string};
type Subscriber={element:()=>SVGUseElement|null;ready:()=>void};
type Pending={subscribers:Set<Subscriber>;attempts:number};
const pending=new Map<string,Pending>();
let timer:ReturnType<typeof setTimeout>|undefined;
function schedule(){if(timer!==undefined||!pending.size)return;timer=setTimeout(measure,120);}
function measure(){
 timer=undefined;
 const resolved:Subscriber[]=[];
 // One read batch for all assets, then state updates. Duplicate marquee icons share a measurement.
 for(const [asset,group] of pending){
  let ok=false,checks=0;
  for(const subscriber of group.subscribers){
   if(++checks>3)break;
   try{const box=subscriber.element()?.getBBox();if(box&&box.width>0&&box.height>0){ok=true;break;}}catch{/* keep fallback */}
  }
  if(ok){pending.delete(asset);resolved.push(...group.subscribers);}
  else if(++group.attempts>=20)pending.delete(asset);
 }
 resolved.forEach(subscriber=>subscriber.ready());schedule();
}
function subscribe(asset:string,subscriber:Subscriber){
 const group=pending.get(asset)??{subscribers:new Set<Subscriber>(),attempts:0};
 group.subscribers.add(subscriber);pending.set(asset,group);schedule();
 return()=>{group.subscribers.delete(subscriber);if(!group.subscribers.size&&pending.get(asset)===group)pending.delete(asset);if(!pending.size&&timer!==undefined){clearTimeout(timer);timer=undefined;}};
}
export function ReliableSolarIcon({asset,fallback,label,...props}:Props){
 const ref=useRef<SVGUseElement>(null);
 const [readyAsset,setReadyAsset]=useState<string|null>(null);
 const valid=/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(asset);
 const ready=valid&&readyAsset===asset;
 useEffect(()=>{setReadyAsset(null);if(!valid)return;return subscribe(asset,{element:()=>ref.current,ready:()=>setReadyAsset(asset)});},[asset,valid]);
 return <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" {...props} data-solar-icon={asset} data-solar-ready={ready?'true':'false'}>
  {label&&<title>{label}</title>}
  {!ready&&<g aria-hidden="true">{fallback}</g>}
  {valid&&<use ref={ref} href={`/solar-icons/${asset}.svg#icon`} width="24" height="24" opacity={ready?1:0} aria-hidden="true"/>}
 </svg>;
}

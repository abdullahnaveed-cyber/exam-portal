"use client";
import Image from 'next/image';
import {useState,type CSSProperties} from 'react';
import {optimizableSiteImage} from '@/lib/public-image-optimization';
type Props={src:string;alt:string;className?:string;style?:CSSProperties;sizes:string;priority?:boolean};
/** Requires an already-positioned parent. Preserve the original source if the optimizer fails. */
export function ResponsiveSiteImage({src,alt,className,style,sizes,priority=false}:Props){
 const [failed,setFailed]=useState<string|null>(null);
 if(optimizableSiteImage(src)&&failed!==src)return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={className} style={style} onError={()=>setFailed(src)}/>;
 return <img src={src} alt={alt} className={className} style={style} loading={priority?'eager':'lazy'} fetchPriority={priority?'high':undefined} decoding="async"/>;
}

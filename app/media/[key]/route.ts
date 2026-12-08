import {createHash} from 'node:crypto';
import {adminDb,firebaseConfigured} from '@/lib/firebase-admin';
import {isImageKey} from '@/lib/media';
export const runtime='nodejs';
const safe={'X-Content-Type-Options':'nosniff'};
const missing=()=>new Response('Not found',{status:404,headers:{...safe,'Cache-Control':'no-store'}});
export async function GET(req:Request,{params}:{params:Promise<{key:string}>}){
 const {key}=await params;if(!firebaseConfigured||!isImageKey(key))return missing();
 try{
  const doc=await adminDb().collection('media').doc(key).get(),record=doc.data();
  const match=/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(record?.data??''));if(!match)return missing();
  const bytes=Buffer.from(match[2],'base64');if(!bytes.length||bytes.toString('base64')!==match[2])return missing();
  const requested=new URL(req.url).searchParams.get('v'),saved=record?.version;
  // Existing legacy entries still work. Only a known matching version is immutable.
  const cache=typeof saved==='string'&&requested===saved?'public, max-age=31536000, immutable':typeof saved==='string'&&requested!==saved?'no-store':'public, max-age=300, s-maxage=300';
  const etag='"'+createHash('sha256').update(bytes).digest('hex')+'"';
  const headers={...safe,'Cache-Control':cache,'ETag':etag,'Content-Type':match[1]};
  if(req.headers.get('if-none-match')?.split(',').map(v=>v.trim().replace(/^W\//,'')).includes(etag))return new Response(null,{status:304,headers});
  return new Response(new Uint8Array(bytes),{headers:{...headers,'Content-Length':String(bytes.length)}});
 }catch{return missing();}
}

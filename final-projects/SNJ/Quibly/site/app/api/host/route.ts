import {env} from 'cloudflare:workers';
import type {devices} from '../../../db/schema';

const respond=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const short=(v:unknown,max:number)=>typeof v==='string'&&v.length<=max?v.trim():'';

// A paired device may only read pending work and submit an automatic result.
// No sign-in session, invite code, author identity or workspace editing access.
export async function POST(req: Request){
 const key=req.headers.get('x-quibly-device');
 if(!key||!/^[a-f0-9]{64}$/.test(key))return respond({},401);
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
 const digest=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 const db=env.DB!;
 const sql=(query:string,...args:unknown[])=>db.prepare(query).bind(...args);
 const device=await sql('SELECT room,model,seen FROM devices WHERE digest=?',digest).first<typeof devices.$inferSelect>();
 if(!device)return respond({},401);
 const body=await req.json<Record<string,unknown>>().catch(()=>null);
 if(!body)return respond({},400);
 const id=device.room;
 // Recheck unresolved questions once when a paired helper upgrades its answer engine.
 const engine=body.engine===2?2:1;
 if(body.action==='next'){
  if(Date.now()-device.seen>30000)await sql('UPDATE devices SET seen=? WHERE digest=?',Date.now(),digest).run();
  const job=await sql(`SELECT q.id,q.text,q.language,r.notes,r.revision FROM questions q
   JOIN rooms r ON r.id=q.room JOIN devices d ON d.room=r.id
   WHERE q.room=? AND d.digest=? AND r.notes<>'' AND q.answer IS NULL
   AND (q.reviewRevision IS NULL OR q.reviewRevision<>r.revision OR coalesce(q.reviewEngine,1)<?) ORDER BY q.rowid LIMIT 1`,id,digest,engine).first();
  if(!job)return respond({job:null});
  const previous=await sql('SELECT text,answer FROM questions WHERE room=? AND ai=0 AND answer IS NOT NULL ORDER BY rowid',id).all();
  return respond({job,previous:previous.results,model:device.model});
 }
 if(body.action!=='result'||!Number.isInteger(body.revision))return respond({},400);
 const answer=short(body.answer,5000);
 if(!answer&&body.unresolved!==true)return respond({},400);
 const result=await sql(`UPDATE questions SET answer=?,translation=?,ai=?,reviewRevision=?,reviewEngine=? WHERE id=? AND room=?
  AND answer IS NULL AND EXISTS(SELECT 1 FROM rooms r JOIN devices d ON d.room=r.id WHERE r.id=? AND r.revision=? AND d.digest=?)`,
  answer||null,answer?short(body.translation,8000)||null:null,answer?1:0,body.revision,engine,short(body.id,36),id,id,body.revision,digest).run();
 return respond({},result.meta.changes?200:409);
}

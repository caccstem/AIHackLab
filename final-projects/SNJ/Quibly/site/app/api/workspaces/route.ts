import {importLink} from './import-link';
import {getChatGPTUser} from '../../chatgpt-auth';
import {env} from 'cloudflare:workers';
import type {rooms,questions} from '../../../db/schema';

type Room = typeof rooms.$inferSelect;
type Question = typeof questions.$inferSelect;
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=(error:string,status=400)=>reply({error},status);
const clean=(v:unknown,max:number)=>typeof v==='string' && v.length<=max ? v.trim() : '';

export async function POST(req: Request){
 const user=await getChatGPTUser();

 if(req.headers.get('origin')!==new URL(req.url).origin || req.headers.get('content-type')!=='application/json') return fail('Invalid request',403);

 const db=env.DB!;
 const sql=(query:string,...args:unknown[])=>db.prepare(query).bind(...args);
 const p=await req.json<Record<string,unknown>>().catch(()=>null);
 if(!p || typeof p.action!=='string') return fail('Invalid request');
 const action=p.action;
 if(!user && !['list','join','ask'].includes(action)){
  return fail('Sign in to create or manage a workspace.',401);
 }
 let uid=user?.userId;
 if(!uid){
  // Only a digest is stored in D1. The random guest credential stays in this tab.
  const key=req.headers.get('x-quibly-guest');
  if(!key || !/^[a-f0-9]{64}$/.test(key))return fail('Reload to start a guest session.',401);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  uid='guest:'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 }
 if(action==='list'){
  const rooms=(await sql('SELECT r.*,d.model AS deviceModel,d.seen AS deviceSeen, (SELECT count(*) FROM members WHERE room=r.id) AS memberCount FROM rooms r JOIN members m ON m.room=r.id LEFT JOIN devices d ON d.room=r.id WHERE m.uid=? ORDER BY r.rowid DESC',uid).all<Room & {memberCount:number,deviceModel:string|null,deviceSeen:number|null}>()).results;
  const rows=(await sql('SELECT q.* FROM questions q JOIN rooms r ON r.id=q.room JOIN members m ON m.room=r.id WHERE m.uid=? AND (r.owner=? OR q.uid=?) ORDER BY q.createdAt',uid,uid,uid).all<Question>()).results;
  const counts=(await sql('SELECT q.room, min(q.text) question, count(*) total, max(q.answer) answer FROM questions q JOIN members m ON q.room=m.room WHERE m.uid=? AND q.answer IS NOT NULL AND q.ai=0 GROUP BY q.room,lower(trim(q.text)) HAVING count(*)>=8 AND count(distinct q.uid)>=2',uid).all<{room:string,question:string,total:number,answer:string}>()).results;
  return reply({workspaces:rooms.map(r=>{
   const isOwner=r.owner===uid;
   return {id:r.id,name:r.name,description:r.description,memberCount:r.memberCount,isOwner,
    ...(isOwner?{notes:r.notes,revision:r.revision,code:r.code,device:r.deviceModel?{model:r.deviceModel,online:Date.now()-Number(r.deviceSeen)<180000}:null}:{}),
    questions:rows.filter(q=>q.room===r.id).map(q=>({id:q.id,text:q.text,reviewed:q.reviewRevision===r.revision,waitingForHost:!r.notes||(!!r.deviceModel&&Date.now()-Number(r.deviceSeen)>=180000),answer:q.answer,language:q.language,translation:q.translation,ai:q.ai,author:q.author,mine:q.uid===uid,createdAt:q.createdAt,suggestion:''})),
    faqs:counts.filter(c=>c.room===r.id).map(c=>({...c,count:c.total}))};
  })});
 }
 if(action==='create'){
  const name=clean(p.name,100);
  if(!name)return fail('Enter an event name.');
  const id=crypto.randomUUID(),code=crypto.randomUUID().replaceAll('-','').slice(0,10).toUpperCase();
  await db.batch([sql('INSERT INTO rooms(id,owner,code,name,description) VALUES(?,?,?,?,?)',id,uid,code,name,clean(p.description,1000)),sql('INSERT INTO members VALUES(?,?)',id,uid)]);
  return reply({workspace:{id,isOwner:true}});
 }
 if(action==='join'){
  const r=await sql('SELECT id,owner FROM rooms WHERE code=?',clean(p.code,10).toUpperCase()).first<Room>();
  if(!r)return fail('Check your invite code.');
  await sql('INSERT OR IGNORE INTO members VALUES(?,?)',r.id,uid).run();
  return reply({workspace:{id:r.id,isOwner:r.owner===uid}});
 }
 const id=clean(p.workspaceId,36);
 const r=await sql('SELECT r.* FROM rooms r JOIN members m ON r.id=m.room WHERE r.id=? AND m.uid=?',id,uid).first<Room>();
 if(!r)return fail('Join this workspace first.',403);
 if(action==='ask'){
  const text=clean(p.text,500);
  if(!text)return fail('Enter a question.');
  const language=clean(p.language,8)||'en';
  if(!['en','zh-Hans','es','ja','ko','fr','de','pt','ar','hi'].includes(language))return fail('Unsupported reply language.');
  await sql('INSERT INTO questions(id,room,uid,author,createdAt,text,language) VALUES(?,?,?,?,?,?,?)',crypto.randomUUID(),id,uid,user?.email ?? "Guest "+uid.slice(6,12),new Date().toISOString(),text,language).run();
  return reply({ok:true});
 }
 if(r.owner!==uid)return fail('Owner access required.',403);
 if(action==='pair'){
  const digest=clean(p.digest,64),model=clean(p.model,128);
  if(!/^[a-f0-9]{64}$/.test(digest)||!model||/cloud/i.test(model))return fail('Invalid local device.');
  const [paired]=await db.batch([
   sql('INSERT INTO devices(room,digest,model) VALUES(?,?,?) ON CONFLICT(room) DO NOTHING',id,digest,model),
   sql('UPDATE questions SET reviewRevision=NULL WHERE room=? AND answer IS NULL AND EXISTS(SELECT 1 FROM devices WHERE room=? AND digest=?)',id,id,digest)
  ]);
  return paired.meta.changes?reply({ok:true}):fail('This workspace is already paired. Refresh to check its status.',409);
 }
 if(action==='unpair'){
  await sql('DELETE FROM devices WHERE room=?',id).run();
  return reply({ok:true});
 }
 if(action==='import-link'){
  const result=await importLink(clean(p.url,2048));
  return reply(result,'error' in result?400:200);
 }
 if(action==='notes'){
  if(typeof p.notes!=='string'||new TextEncoder().encode(p.notes).length>Math.max(12000,new TextEncoder().encode(r.notes).length))return fail('Shorten your notes before saving.');
  const result=await sql('UPDATE rooms SET notes=?,revision=revision+1 WHERE id=? AND revision=?',p.notes.trim(),id,Number(p.revision)).run();
  return result.meta.changes?reply({ok:true}):fail('Notes changed elsewhere. Reload before editing.',409);
 }
 if(action==='answer'){
  const answer=clean(p.answer,5000);
  if(!answer)return fail('Enter an answer.');
  const qid=clean(p.questionId,36);
  if(!p.ai){
   // D1 batches are transactional. Only the first reply to a pending question can append notes.
   const [,sent]=await db.batch([
    sql(`UPDATE rooms SET notes=notes || CASE WHEN notes='' THEN '' ELSE char(10)||char(10) END ||
         'Q: ' || q.text || char(10) || 'A: ' || ?, revision=revision+1
         FROM questions AS q WHERE rooms.id=? AND q.room=rooms.id AND q.id=? AND q.answer IS NULL`,answer,id,qid),
    sql('UPDATE questions SET answer=?,ai=0 WHERE room=? AND id=? AND answer IS NULL',answer,id,qid)
   ]);
   return sent.meta.changes?reply({ok:true}):fail('This question was already answered.',409);
  }
  const result=await sql('UPDATE questions SET answer=?,translation=?,ai=1 WHERE room=? AND id=? AND answer IS NULL AND EXISTS(SELECT 1 FROM rooms WHERE id=? AND revision=?)',answer,clean(p.translation,8000)||null,id,qid,id,Number(p.revision)).run();
  return result.meta.changes?reply({ok:true}):fail('Already answered or notes changed.',409);
 }
 return fail('Unknown action');
}

import {z} from 'zod/v4';
import {getStudyUser,json,sameOrigin} from '../../study-auth';
import {friendDb,pairId,canMessage,allowAction} from '../../friend-store';
export const dynamic='force-dynamic';
const materialPrefix='study-grove-material-v1:';
const materialTitle=z.string().trim().min(1).max(60);
const materialCard=z.object({
 question:z.string().trim().min(1).max(300),answer:z.string().trim().min(1).max(800),
 format:z.enum(['recall','multiple-choice','fill-in-the-blank']).optional(),
 choices:z.array(z.string().max(800)).max(4).optional(),
 term:z.string().max(120).optional(),example:z.string().max(300).optional(),
 reversePrompt:z.string().max(300).optional(),reverseAnswer:z.string().max(800).optional(),
 oneWay:z.boolean().optional(),solution:z.string().max(2000).optional()
});
const documentFormatting={
 font:z.string().max(100).optional(),
 delta:z.object({ops:z.array(z.object({
  insert:z.string().max(30001),
  attributes:z.object({
   bold:z.literal(true).optional(),italic:z.literal(true).optional(),underline:z.literal(true).optional(),
   strike:z.literal(true).optional(),color:z.string().max(40).optional(),background:z.string().max(40).optional(),
   list:z.enum(['bullet','ordered','checked','unchecked']).optional(),
   indent:z.number().int().min(0).max(8).optional(),header:z.number().int().min(1).max(4).optional(),
  }).optional()
 })).min(1).max(30000)}).optional(),
};
const sharedMaterial=z.union([
 z.object({kind:z.enum(['cards','problems']),title:materialTitle,cards:z.array(materialCard).min(1).max(100)}),
 z.object({kind:z.literal('guide'),title:materialTitle,content:z.string().trim().min(1).max(11000),...documentFormatting}),
 z.object({kind:z.literal('notes'),title:materialTitle,content:z.string().trim().min(1).max(30000),...documentFormatting})
]);
function unpackMessage<T extends {body:string}>(row:T){
 if(!row.body.startsWith(materialPrefix))return row;
 try{
  const material=sharedMaterial.parse(JSON.parse(row.body.slice(materialPrefix.length)));
  return {...row,body:'Shared: '+material.title,material};
 }catch{return row}
}
export async function GET(request:Request){const user=await getStudyUser(request);if(!user)return json({error:'Sign in required'},401);const url=new URL(request.url),peer=url.searchParams.get('friend');if(!peer||peer.length>100)return json({error:'Choose a friend'},400);if(!await canMessage(user.id,peer))return json({error:'Messages are available only between accepted friends.'},403);
const raw=url.searchParams.get('before'),before=raw===null?Number.MAX_SAFE_INTEGER:Number(raw);if(!Number.isSafeInteger(before)||before<1)return json({error:'Invalid message cursor'},400);
const results=await friendDb().prepare('SELECT id,sender_id AS senderId,body,created_at AS createdAt FROM study_messages WHERE pair_id=? AND id<? ORDER BY id DESC LIMIT 51').bind(pairId(user.id,peer),before).all<{id:number,senderId:string,body:string,createdAt:number}>();const rows=results.results;return json({messages:rows.slice(0,50).reverse().map(unpackMessage),hasOlder:rows.length>50});}
export async function POST(request:Request){const raw=await request.text();if(!sameOrigin(request))return json({error:'Invalid origin'},403);const user=await getStudyUser(request);if(!user)return json({error:'Sign in required'},401);let body;try{if(raw.length>60000||!request.headers.get('content-type')?.startsWith('application/json'))throw Error();body=JSON.parse(raw);if(!body||typeof body!=='object')throw Error()}catch{return json({error:'Invalid request'},400)}
const peer=body.friend,nonce=body.nonce;
if(typeof peer!=='string'||peer.length>100||typeof nonce!=='string'||!/^[a-zA-Z0-9-]{16,64}$/.test(nonce))return json({error:'Choose a friend and try again.'},400);
let text:string;
if(body.material!==undefined){
 const parsed=sharedMaterial.safeParse(body.material);
 if(!parsed.success)return json({error:'This material cannot be shared. Check its title, content and size.'},400);
 text=materialPrefix+JSON.stringify(parsed.data);
 if(text.length>50000)return json({error:'This copy is too large to send. Share a smaller set.'},413);
}else{
 text=typeof body.message==='string'?body.message.trim():'';
 if(!text||text.length>1000||text.startsWith(materialPrefix))return json({error:'Write a message of 1–1,000 characters.'},400);
}
if(!await canMessage(user.id,peer))return json({error:'Messages are available only between accepted friends.'},403);
if(!await allowAction(user.id,'message',60,60000))return json({error:'You’re sending messages quickly. Try again in a minute.'},429);
// Recheck friendship and blocking in the insert so revocation wins a concurrent send.
const result=await friendDb().prepare(`INSERT INTO study_messages (pair_id,sender_id,receiver_id,body,nonce,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM study_friendships WHERE id=? AND status='accepted') AND NOT EXISTS (SELECT 1 FROM study_blocks WHERE id IN (?,?)) ON CONFLICT(sender_id,nonce) DO NOTHING RETURNING id`).bind(pairId(user.id,peer),user.id,peer,text,nonce,Date.now(),pairId(user.id,peer),user.id+'|'+peer,peer+'|'+user.id).first();
if(!result){const previous=await friendDb().prepare('SELECT id FROM study_messages WHERE sender_id=? AND nonce=? AND pair_id=?').bind(user.id,nonce,pairId(user.id,peer)).first();if(!previous)return json({error:'The connection changed. Refresh your friends list.'},409)}
return json({ok:true});}

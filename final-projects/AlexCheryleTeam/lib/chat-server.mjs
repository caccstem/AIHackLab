import { accountIdentity } from './accounts-server.mjs';
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const visible=(row,hash)=>({id:row.id,body:row.body,createdAt:row.created_at,mine:row.sender_hash===hash});
export async function chatApi(request,env){
 const url=new URL(request.url),historyPath=url.pathname==='/api/social/chat-history';if(url.pathname!=='/api/social/messages'&&!historyPath)return null;
 if(!env.DB)return reply({error:'Chat is temporarily unavailable. Try again shortly.'},503);
 if(!['GET','POST'].includes(request.method)||(historyPath&&request.method!=='POST'))return reply({error:'Method not allowed.'},405);
 if(request.method==='POST'){
  if(request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)return reply({error:'Request not allowed.'},403);
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'JSON required.'},415);
  if(Number(request.headers.get('Content-Length'))>12000)return reply({error:'Message too large.'},413);
 }
 try{
  const hash=await accountIdentity(request,env);if(!hash)return reply({error:'Log into your saved account to use chat.'},401);
  let payload=null;
  if(request.method==='POST'){const raw=await request.text();if(raw.length>12000)return reply({error:'Message too large.'},413);payload=JSON.parse(raw)}
  const input=request.method==='GET'?url.searchParams.get('friendCode'):payload?.friendCode;
  const friendCode=typeof input==='string'?input.trim().toUpperCase():'';
  if(!/^FR-(?:[A-F0-9]{6}-){3}[A-F0-9]{6}$/.test(friendCode))return reply({error:'Choose an accepted friend to open a chat.'},400);
  const person=await env.DB.prepare('SELECT account_hash,nickname,picture FROM profiles WHERE friend_code=?').bind(friendCode).first();
  if(!person||person.account_hash===hash)return reply({error:'Chat is available only between accepted friends.'},403);
  const pair=[hash,person.account_hash].sort().join(':');
  const friendship=await env.DB.prepare("SELECT pair_key FROM friendships WHERE pair_key=? AND status='accepted'").bind(pair).first();
  if(!friendship)return reply({error:'Chat is available only between accepted friends. This connection may have been removed or blocked.'},403);
  const friend={nickname:person.nickname,friendCode,picture:person.picture||'preset:cat'};
  if(request.method==='GET'||historyPath){
   const before=request.method==='GET'?url.searchParams.get('before'):(payload.before==null?null:String(payload.before)),after=request.method==='GET'?url.searchParams.get('after'):(payload.after==null?null:String(payload.after));
   if((before!==null&&after!==null)||[before,after].some((n,i)=>n!==null&&(!/^\d+$/.test(n)||!Number.isSafeInteger(Number(n))||Number(n)<(i===0?1:0))))return reply({error:'Invalid message page.'},400);
   const clause=before!==null?' AND m.id<?':after!==null?' AND m.id>?':'';
   const query="SELECT m.id,m.body,m.sender_hash,m.created_at FROM messages m JOIN friendships f ON f.pair_key=m.pair_key AND f.status='accepted' WHERE m.pair_key=?"+clause+' ORDER BY m.id '+(after!==null?'ASC':'DESC')+' LIMIT 51';
   const {results}=await env.DB.prepare(query).bind(...(before!==null||after!==null?[pair,Number(before??after)]:[pair])).all();
   const more=results.length>50,rows=results.slice(0,50);if(after===null)rows.reverse();
   return reply({friend,messages:rows.map(row=>visible(row,hash)),hasMore:more});
  }
  const body=typeof payload.body==='string'?payload.body.trim():'';
  if(!body||[...body].length>1000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(body))return reply({error:'Write a message using 1–1,000 characters.'},400);
  const clientId=payload.clientId;
  if(typeof clientId!=='string'||!/^[a-zA-Z0-9-]{16,80}$/.test(clientId))return reply({error:'Please refresh the chat and send again.'},400);
  const find=()=>env.DB.prepare('SELECT id,body,sender_hash,created_at FROM messages WHERE pair_key=? AND sender_hash=? AND client_id=?').bind(pair,hash,clientId).first();
  let row=await find();
  if(row)return row.body===body?reply({friend,message:visible(row,hash)}):reply({error:'This message was already sent. Refresh the chat before sending a different message.'},409);
  const now=Date.now();
  // Recheck the connection atomically with the write, and deduplicate retries.
  const result=await env.DB.prepare("INSERT OR IGNORE INTO messages (pair_key,sender_hash,client_id,body,created_at) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM friendships WHERE pair_key=? AND status='accepted') AND (SELECT COUNT(*) FROM messages WHERE sender_hash=? AND created_at>?)<30").bind(pair,hash,clientId,body,now,pair,hash,now-60000).run();
  row=await find();
  if(row)return row.body===body?reply({friend,message:visible(row,hash)},result.meta.changes===1?201:200):reply({error:'This message was already sent. Refresh the chat before sending a different message.'},409);
  const accepted=await env.DB.prepare("SELECT pair_key FROM friendships WHERE pair_key=? AND status='accepted'").bind(pair).first();
  return accepted?reply({error:'You sent several messages quickly. Wait a minute, then try again.'},429):reply({error:'This friend connection is no longer available.'},403);
 }catch(error){return reply({error:error instanceof SyntaxError?'Invalid message request.':'Chat could not connect. Your draft has not been sent; try again.'},error instanceof SyntaxError?400:503)}
}

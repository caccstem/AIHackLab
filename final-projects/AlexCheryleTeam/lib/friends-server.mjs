import { accountIdentity } from './accounts-server.mjs';
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const publicProfile=p=>p?{nickname:p.nickname,friendCode:p.friend_code,picture:p.picture||'preset:cat'}:null;
export async function friendsApi(request,env){
 const path=new URL(request.url).pathname;
 if(!['/api/social/profile','/api/social/friends'].includes(path))return null;
 if(!env.DB)return reply({error:'Friends are temporarily unavailable. Please try again.'},503);
 const method=request.method;
 if(!['GET','POST','PUT'].includes(method))return reply({error:'Method not allowed.'},405);
 if(method!=='GET'){
  if(request.headers.get('Origin')&&request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Request not allowed.'},403);
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'JSON required.'},415);
  if(Number(request.headers.get('Content-Length'))>2048)return reply({error:'Request too large.'},413);
 }
 try{
  const hash=await accountIdentity(request,env);if(!hash)return reply({error:'Open a saved account before using Friends.'},401);
  let profile=await env.DB.prepare('SELECT nickname,friend_code,picture FROM profiles WHERE account_hash=?').bind(hash).first();
  if(path==='/api/social/profile'){
   if(method==='GET')return reply({profile:publicProfile(profile)});
   if(method!=='PUT')return reply({error:'Method not allowed.'},405);
   const body=await request.text();if(body.length>2048)return reply({error:'Request too large.'},413);
   const input=JSON.parse(body).nickname;
   if(typeof input!=='string')return reply({error:'Enter a name or nickname.'},400);
   const nickname=input.normalize('NFKC').trim().replace(/ +/g,' ');
   if(!nickname||[...nickname].length>24||/[\p{Cc}\p{Cf}<>&]/u.test(nickname))return reply({error:'Use 1–24 characters for your name or nickname, without line breaks or < > & symbols.'},400);
   if(profile)await env.DB.prepare('UPDATE profiles SET nickname=? WHERE account_hash=?').bind(nickname,hash).run();
   else{
    for(let attempt=0;attempt<3;attempt++){
     const friendCode='FR-'+Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,'0')).join('').toUpperCase().match(/.{6}/g).join('-');
     await env.DB.prepare('INSERT OR IGNORE INTO profiles (account_hash,friend_code,nickname) VALUES (?,?,?)').bind(hash,friendCode,nickname).run();
     profile=await env.DB.prepare('SELECT nickname,friend_code,picture FROM profiles WHERE account_hash=?').bind(hash).first();
     if(profile)break;
    }
    if(!profile)return reply({error:'Please try saving your nickname again.'},503);
   }
   profile=await env.DB.prepare('SELECT nickname,friend_code,picture FROM profiles WHERE account_hash=?').bind(hash).first();
   return reply({profile:publicProfile(profile)});
  }
  if(!profile)return reply({error:'Choose a name or nickname before making friends.'},403);
  if(method==='GET')return reply(await list(env.DB,hash,profile));
  if(method!=='POST')return reply({error:'Method not allowed.'},405);
  const body=await request.text();if(body.length>2048)return reply({error:'Request too large.'},413);
  const {action,friendCode:input}=JSON.parse(body),friendCode=typeof input==='string'?input.trim().toUpperCase():'';
  if(!['send','accept','decline','cancel','remove','block','unblock'].includes(action))return reply({error:'Unknown friend action.'},400);
  if(!/^FR-(?:[A-F0-9]{6}-){3}[A-F0-9]{6}$/.test(friendCode))return reply({error:'Enter a shareable friend code starting with FR. Keep your SS login code private.'},400);
  const other=await env.DB.prepare('SELECT account_hash FROM profiles WHERE friend_code=?').bind(friendCode).first();
  if(!other)return reply({error:'Friend code not found. Check it and try again.'},404);
  const target=other.account_hash;
  if(target===hash)return reply({error:'That is your own friend code.'},400);
  const [low,high]=[hash,target].sort(),pair=low+':'+high;
  let row=await env.DB.prepare('SELECT sender_hash,status FROM friendships WHERE pair_key=?').bind(pair).first();
  if(action==='send'){
   if(row)return reply({error:row.status==='accepted'?'You are already friends.':row.status==='pending'?(row.sender_hash===hash?'Your request is already waiting for a reply.':'They already sent you a request. Accept it from your requests list.'):'This request cannot be sent.'},409);
   // Bounded outstanding requests; the condition is checked atomically with insertion.
   const result=await env.DB.prepare("INSERT OR IGNORE INTO friendships (pair_key,low_hash,high_hash,sender_hash,status,created_at) SELECT ?,?,?,?,'pending',? WHERE (SELECT COUNT(*) FROM friendships WHERE sender_hash=? AND status='pending')<30").bind(pair,low,high,hash,Date.now(),hash).run();
   if(result.meta.changes!==1)return reply({error:'You have a request pending already, or 30 unanswered requests. Cancel a request before sending more.'},409);
  }else if(action==='block'){
   // A user cannot replace someone else's block or learn their blocked list.
   if(row?.status==='blocked'&&row.sender_hash!==hash)return reply({error:'This action is unavailable.'},409);
   await env.DB.prepare("INSERT INTO friendships (pair_key,low_hash,high_hash,sender_hash,status,created_at) VALUES (?,?,?,?,'blocked',?) ON CONFLICT(pair_key) DO UPDATE SET sender_hash=excluded.sender_hash,status='blocked' WHERE friendships.status<>'blocked' OR friendships.sender_hash=excluded.sender_hash").bind(pair,low,high,hash,Date.now()).run();
  }else{
   const permitted=row&&(action==='accept'||action==='decline'?row.status==='pending'&&row.sender_hash!==hash:action==='cancel'?row.status==='pending'&&row.sender_hash===hash:action==='remove'?row.status==='accepted':row.status==='blocked'&&row.sender_hash===hash);
   if(!permitted)return reply({error:'This request changed. Refresh your friends list.'},409);
   const result=action==='accept'?await env.DB.prepare("UPDATE friendships SET status='accepted' WHERE pair_key=? AND status='pending' AND sender_hash<>?").bind(pair,hash).run():await env.DB.prepare('DELETE FROM friendships WHERE pair_key=? AND status=? AND sender_hash=?').bind(pair,row.status,row.sender_hash).run();
   if(result.meta.changes!==1)return reply({error:'This request changed. Refresh your friends list.'},409);
  }
  return reply(await list(env.DB,hash,profile));
 }catch(error){return reply({error:error instanceof SyntaxError?'Invalid request.':'Could not update Friends. Please try again.'},error instanceof SyntaxError?400:503)}
}
async function list(db,hash,profile){
 const {results}=await db.prepare('SELECT f.status,f.sender_hash,p.nickname,p.friend_code,p.picture FROM friendships f JOIN profiles p ON p.account_hash=CASE WHEN f.low_hash=? THEN f.high_hash ELSE f.low_hash END WHERE f.low_hash=? OR f.high_hash=? ORDER BY f.created_at DESC').bind(hash,hash,hash).all();
 const data={profile:publicProfile(profile),friends:[],incoming:[],outgoing:[],blocked:[]};
 for(const row of results){const person=publicProfile(row);if(row.status==='accepted')data.friends.push(person);else if(row.status==='pending')data[row.sender_hash===hash?'outgoing':'incoming'].push(person);else if(row.status==='blocked'&&row.sender_hash===hash)data.blocked.push(person)}
 return data;
}

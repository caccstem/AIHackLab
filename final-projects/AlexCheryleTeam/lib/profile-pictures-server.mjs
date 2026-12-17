import { accountIdentity } from './accounts-server.mjs';
export const picturePresets=['cat','dog','rabbit','panda','bear','fox','tiger','penguin'];
const photoPattern=/^photo:([a-f0-9-]{36})$/;
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const view=row=>({nickname:row.nickname,friendCode:row.friend_code,picture:row.picture});
const key=picture=>'profile-pictures/'+photoPattern.exec(picture)[1]+'.jpg';
export async function pictureApi(request,env){
 if(new URL(request.url).pathname!=='/api/social/profile-picture')return null;
 if(!['POST','PUT'].includes(request.method))return reply({error:'Method not allowed.'},405);
 if(request.headers.get('Origin')&&request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Request not allowed.'},403);
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'JSON required.'},415);
 if(Number(request.headers.get('Content-Length'))>140000)return reply({error:'Picture too large. Choose a smaller image.'},413);
 if(!env.DB)return reply({error:'Profile pictures are temporarily unavailable.'},503);
 let newKey=null,committed=false;
 try{
  const hash=await accountIdentity(request,env);if(!hash)return reply({error:'Open your saved account before changing profile pictures.'},401);
  const raw=await request.text();if(raw.length>140000)return reply({error:'Picture too large. Choose a smaller image.'},413);
  const body=JSON.parse(raw);
  if(request.method==='POST'){
   if(!photoPattern.test(body?.picture||''))return reply({error:'Picture not found.'},404);
   const owner=await env.DB.prepare('SELECT account_hash FROM profiles WHERE picture=?').bind(body.picture).first();
   if(!owner)return reply({error:'Picture not found.'},404);
   if(owner.account_hash!==hash){const pair=[hash,owner.account_hash].sort().join(':');const connection=await env.DB.prepare("SELECT pair_key FROM friendships WHERE pair_key=? AND status IN ('pending','accepted')").bind(pair).first();if(!connection)return reply({error:'This picture is not available to this account.'},403)}
   if(!env.BUCKET)return reply({error:'Photo storage is temporarily unavailable.'},503);
   const file=await env.BUCKET.get(key(body.picture));if(!file)return reply({error:'Picture not found.'},404);
   const bytes=new Uint8Array(await file.arrayBuffer());if(bytes.length>100000)return reply({error:'Picture could not be loaded.'},503);
   let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
   return reply({picture:body.picture,dataUrl:'data:image/jpeg;base64,'+btoa(binary)});
  }
  const profile=await env.DB.prepare('SELECT nickname,friend_code,picture FROM profiles WHERE account_hash=?').bind(hash).first();
  if(!profile)return reply({error:'Save a name or nickname first, then choose your picture.'},403);
  let picture;
  if(typeof body?.preset==='string'&&picturePresets.includes(body.preset)&&body.imageData===undefined)picture='preset:'+body.preset;
  else if(typeof body?.imageData==='string'&&body.preset===undefined){
   if(!env.BUCKET)return reply({error:'Photo storage is temporarily unavailable. You can still choose an animal picture.'},503);
   const match=/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(body.imageData);
   if(!match)return reply({error:'Choose an image using the photo picker.'},400);
   let bytes;try{bytes=Uint8Array.from(atob(match[1]),c=>c.charCodeAt(0))}catch{return reply({error:'Could not read this image. Choose another picture.'},400)}
   if(bytes.length>100000)return reply({error:'Picture too large. Choose a smaller image.'},413);
   if(!isProfileJpeg(bytes))return reply({error:'Could not read this image. Choose another picture.'},400);
   picture='photo:'+crypto.randomUUID();newKey=key(picture);await env.BUCKET.put(newKey,bytes,{httpMetadata:{contentType:'image/jpeg'}});
  }else return reply({error:'Choose an animal picture or upload a photo.'},400);
  const result=await env.DB.prepare('UPDATE profiles SET picture=? WHERE account_hash=? AND picture=?').bind(picture,hash,profile.picture).run();
  if(result.meta.changes!==1)return reply({error:'Your profile changed in another tab. Refresh and try again.'},409);
  committed=true;
  if(photoPattern.test(profile.picture)&&profile.picture!==picture&&env.BUCKET)await env.BUCKET.delete(key(profile.picture)).catch(()=>{});
  return reply({profile:view({...profile,picture})});
 }catch(error){return reply({error:error instanceof SyntaxError?'Invalid picture request.':'Could not update the picture. Please try again.'},error instanceof SyntaxError?400:503)}
 finally{if(newKey&&!committed&&env.BUCKET)await env.BUCKET.delete(newKey).catch(()=>{})}
}
// Browser-normalized square JPEGs only: bounded size, dimensions, and format.
export function isProfileJpeg(bytes){
 if(bytes.length<12||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)return false;
 let offset=2;
 while(offset+4<bytes.length){
  if(bytes[offset++]!==255)return false;while(bytes[offset]===255)offset++;
  const marker=bytes[offset++];if(marker===218||marker===217)return false;
  if(marker===1||(marker>=208&&marker<=215))continue;
  const length=bytes[offset]*256+bytes[offset+1];if(length<2||offset+length>bytes.length)return false;
  if([192,193,194].includes(marker))return length>=8&&bytes[offset+3]*256+bytes[offset+4]===320&&bytes[offset+5]*256+bytes[offset+6]===320;
  offset+=length;
 }
 return false;
}

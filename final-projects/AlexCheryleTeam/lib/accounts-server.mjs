// Codes are private bearer credentials. Only their SHA-256 digest is stored.
const headers={'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
const valid=data=>data&&typeof data==='object'&&!Array.isArray(data)&&JSON.stringify(data).length<=200000;
export async function accountApi(request,env){
 const path=new URL(request.url).pathname;
 if(path!=='/api/accounts'&&path!=='/api/account')return null;
 if(!env.DB)return reply({error:'Account storage is temporarily unavailable.'},503);
 if(!['GET','POST','PUT'].includes(request.method))return reply({error:'Method not allowed.'},405);
 if(request.method!=='GET'){
  const origin=request.headers.get('Origin');
  if(origin&&origin!==new URL(request.url).origin)return reply({error:'Request not allowed.'},403);
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'JSON required.'},415);
  if(Number(request.headers.get('Content-Length'))>210000)return reply({error:'Progress file is too large.'},413);
 }
 try{
  if(path==='/api/accounts'){
   if(request.method!=='POST')return reply({error:'Method not allowed.'},405);
   const body=await request.text();if(body.length>210000)return reply({error:'Progress file is too large.'},413);
   const {data}=JSON.parse(body);if(!valid(data))return reply({error:'Invalid progress.'},400);
   for(let attempt=0;attempt<3;attempt++){
    const bytes=crypto.getRandomValues(new Uint8Array(24));const code='SS-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('').match(/.{1,8}/g).join('-');
    const hash=await digest(code);
    const result=await env.DB.prepare('INSERT OR IGNORE INTO accounts (code_hash,data,revision,updated_at) VALUES (?,?,0,?)').bind(hash,JSON.stringify(data),Date.now()).run();
    if(result.meta.changes===1)return reply({code,revision:0},201);
   }
   return reply({error:'Please try creating your account again.'},503);
  }
  const code=(request.headers.get('X-SmallSteps-Code')||'').trim().toUpperCase();
  if(!/^SS-(?:[0-9A-F]{8}-){5}[0-9A-F]{8}$/.test(code))return reply({error:'That user code was not found. Check the whole code and try again.'},401);
  const hash=await digest(code);
  if(request.method==='GET'){
   const row=await env.DB.prepare('SELECT data,revision FROM accounts WHERE code_hash=?').bind(hash).first();
   return row?reply({data:JSON.parse(row.data),revision:row.revision}):reply({error:'That user code was not found. Check the whole code and try again.'},401);
  }
  if(request.method!=='PUT')return reply({error:'Method not allowed.'},405);
  const body=await request.text();if(body.length>210000)return reply({error:'Progress file is too large.'},413);
  const {data,revision}=JSON.parse(body);
  if(!valid(data)||!Number.isSafeInteger(revision)||revision<0)return reply({error:'Invalid progress.'},400);
  const result=await env.DB.prepare('UPDATE accounts SET data=?,revision=revision+1,updated_at=? WHERE code_hash=? AND revision=?').bind(JSON.stringify(data),Date.now(),hash,revision).run();
  if(result.meta.changes===1)return reply({revision:revision+1});
  const row=await env.DB.prepare('SELECT revision FROM accounts WHERE code_hash=?').bind(hash).first();
  return row?reply({error:'Another tab or device saved newer progress. Restore the saved account before continuing to sync.'},409):reply({error:'User code not found.'},401);
 }catch(error){return reply({error:error instanceof SyntaxError?'Invalid request.':'Could not reach account storage. Your device progress is safe.'},error instanceof SyntaxError?400:503)}
}
async function digest(code){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code.toUpperCase()))),b=>b.toString(16).padStart(2,'0')).join('')}
// Authenticate social operations without exposing account progress or private hashes.
export async function accountIdentity(request,env){
 const code=(request.headers.get('X-SmallSteps-Code')||'').trim().toUpperCase();
 if(!/^SS-(?:[0-9A-F]{8}-){5}[0-9A-F]{8}$/.test(code))return null;
 const hash=await digest(code);
 return await env.DB.prepare('SELECT 1 AS present FROM accounts WHERE code_hash=?').bind(hash).first()?hash:null;
}

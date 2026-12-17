// Quibly host for Node 22+. All remote requests go to this Site over HTTPS.
import './answer-engine.js';
import {createServer} from 'node:http';
import {randomBytes,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';

const site='https://quibly.peter2sim.chatgpt.site';
const dir=join(homedir(),'.quibly-host');
const file=join(dir,'devices.json');
const endpoint='http://127.0.0.1:11437/api/';
const {savedAnswer,askLocal,translateAnswer}=globalThis.QuiblyEngine;
process.umask(0o077);
mkdirSync(dir,{recursive:true,mode:0o700});
let devices=[];
try{devices=JSON.parse(readFileSync(file,'utf8'))}catch(err){if(err.code!=='ENOENT')throw err}
function persist(){
 writeFileSync(file+'.new',JSON.stringify(devices),{mode:0o600});
 renameSync(file+'.new',file);
}
let serverProcess;
async function models(){
 const tags=async()=>{
  const res=await fetch(endpoint+'tags',{signal:AbortSignal.timeout(3000),redirect:'error'});
  if(!res.ok)throw Error('Ollama unavailable');
  return (await res.json()).models.filter(m=>!m.remote_host&&!/cloud/i.test(m.name)).map(m=>m.name);
 };
 try{return await tags()}catch{
  if(!serverProcess){
   serverProcess=spawn('ollama',['serve'],{stdio:'ignore',env:{...process.env,OLLAMA_HOST:'127.0.0.1:11437',OLLAMA_NO_CLOUD:'1',OLLAMA_ORIGINS:''}});
   serverProcess.on('error',()=>{serverProcess=null});
   serverProcess.on('exit',()=>{serverProcess=null});
  }
  for(let i=0;i<12;i++){
   await pause(400);
   try{return await tags()}catch{}
  }
  throw Error('Start Ollama or install it on this computer.');
 }
}
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{serverProcess?.kill();process.exit()});
async function call(device,data){
 const res=await fetch(site+'/api/host',{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
  headers:{'Content-Type':'application/json','X-Quibly-Device':device.key},body:JSON.stringify({...data,engine:2})});
 if(res.status===401){
  if(Date.now()>device.created+120000){
   devices=devices.filter(item=>item!==device);
   persist();
  }
  return null;
 }
 if(res.status===409)return null;
 if(!res.ok)throw Error('Site unavailable');
 return res.json();
}
async function poll(device,available){
 if(!available.includes(device.model))return;
 const data=await call(device,{action:'next'});
 if(!data?.job||data.model!==device.model)return;
 const q=data.job;
 const host={model:device.model,endpoint,controller:new AbortController()};
 const answer=savedAnswer({questions:data.previous,notes:q.notes},q)||await askLocal(host,q.notes,q.text);
 const translation=answer?await translateAnswer(host,answer,q.language).catch(()=>null):null;
 await call(device,{action:'result',id:q.id,revision:q.revision,answer,translation,unresolved:!answer});
}
async function loop(){
 for(;;){
  try{
   if(devices.length){
    const available=await models();
    for(const device of [...devices]){
     try{await poll(device,available)}catch{console.warn('Will retry the workspace connection.')}
    }
   }
  }catch{console.warn('Waiting for local Ollama.')}
  await pause(7000);
 }
}
// Pairing only. Never expose a model proxy, workspace data or device keys.
createServer(async(req,res)=>{
 const send=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))};
 if(req.headers.host!=='127.0.0.1:11436'||req.headers.origin!==site)return send(403,{});
 res.setHeader('Access-Control-Allow-Origin',site);
 res.setHeader('Access-Control-Allow-Private-Network','true');
 res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
 res.setHeader('Access-Control-Allow-Headers','Content-Type');
 if(req.method==='OPTIONS')return send(204,{});
 if(req.method!=='POST'||req.headers['content-type']!=='application/json')return send(403,{});
 try{
  let text='';
  for await(const chunk of req){text+=chunk;if(text.length>1024)return send(413,{})}
  const {model}=JSON.parse(text);
  const names=await models();
  if(req.url==='/models')return send(200,{models:names});
  if(req.url!=='/pair'||!names.includes(model))return send(400,{error:'Choose an installed local model.'});
  const key=randomBytes(32).toString('hex');
  devices.push({model,key,created:Date.now()});
  persist();
  send(200,{digest:createHash('sha256').update(key).digest('hex')});
 }catch{send(503,{error:'Check that Ollama is installed and running.'})}
}).listen(11436,'127.0.0.1',()=>{console.log('Quibly host ready');void loop()});

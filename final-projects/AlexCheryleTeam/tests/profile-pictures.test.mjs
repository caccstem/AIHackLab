import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import vm from 'node:vm';
import {accountApi} from '../lib/accounts-server.mjs';
import {friendsApi} from '../lib/friends-server.mjs';
import {chatApi} from '../lib/chat-server.mjs';
import {pictureApi,isProfileJpeg,picturePresets} from '../lib/profile-pictures-server.mjs';
const sqlite=new DatabaseSync(':memory:');for(const name of fs.readdirSync(new URL('../drizzle/',import.meta.url)).filter(n=>n.endsWith('.sql')).sort())sqlite.exec(fs.readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8').replaceAll('--> statement-breakpoint',''));
const DB={prepare(sql){return {bind(...args){return {async first(){return sqlite.prepare(sql).get(...args)},async all(){return {results:sqlite.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}}}}}}}};
const files=new Map();let putCount=0,failPut=false;
const BUCKET={async put(key,bytes){if(failPut)throw Error('Storage offline');putCount++;files.set(key,new Uint8Array(bytes))},async get(key){const bytes=files.get(key);return bytes?{async arrayBuffer(){return bytes.slice().buffer}}:null},async delete(key){files.delete(key)}};
async function request(code,path,method='GET',body,env={DB,BUCKET}){const req=new Request('https://test.local'+path,{method,headers:{...(code?{'X-SmallSteps-Code':code}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const response=await accountApi(req,env)||await friendsApi(req,env)||await chatApi(req,env)||await pictureApi(req,env);return {status:response.status,...await response.json()}}
async function create(nickname){const {code}=await request(null,'/api/accounts','POST',{data:{xp:42}});if(nickname)await request(code,'/api/social/profile','PUT',{nickname});return code}
const [a,b,c,d]=await Promise.all([create('Mochi'),create('Kit'),create('Sky'),create()]);
const profile=async code=>(await request(code,'/api/social/profile')).profile;
const set=(code,body,env)=>request(code,'/api/social/profile-picture','PUT',body,env);
const read=(code,picture)=>request(code,'/api/social/profile-picture','POST',{picture});
assert.equal((await profile(a)).picture,'preset:cat');assert.equal((await set(null,{preset:'dog'})).status,401);assert.equal((await set(d,{preset:'dog'})).status,403);
for(const preset of picturePresets){assert.equal((await set(a,{preset})).profile.picture,'preset:'+preset);assert(fs.existsSync(new URL('../public/profile-pictures/'+preset+'.svg',import.meta.url)))}
assert.equal((await set(a,{preset:'javascript:alert(1)'})).status,400);assert.equal((await set(a,{preset:'dog',imageData:'bad'})).status,400);
const jpeg=fs.readFileSync(new URL('./fixtures/profile-320.jpg',import.meta.url));assert(isProfileJpeg(jpeg));const dataUrl='data:image/jpeg;base64,'+jpeg.toString('base64');
for(const imageData of ['data:image/svg+xml;base64,PHN2Zz4=','data:image/jpeg;base64,bm90IGFuIGltYWdl','https://example.test/picture.jpg'])assert.equal((await set(a,{imageData})).status,400);
assert.equal((await set(a,{imageData:'data:image/jpeg;base64,'+Buffer.alloc(100001).toString('base64')})).status,413);
let result=await set(a,{imageData:dataUrl});assert.equal(result.status,200);const photo=result.profile.picture;assert(photo.startsWith('photo:'));assert.equal(files.size,1);assert.equal((await read(a,photo)).dataUrl,dataUrl);assert.equal((await read(null,photo)).status,401);assert.equal((await read(c,photo)).status,403);
const ap=await profile(a),bp=await profile(b);
await request(a,'/api/social/friends','POST',{action:'send',friendCode:bp.friendCode});assert.equal((await read(b,photo)).status,200,'incoming request picture is visible');
await request(b,'/api/social/friends','POST',{action:'accept',friendCode:ap.friendCode});assert.equal((await request(b,'/api/social/friends')).friends[0].picture,photo);
assert.equal((await request(b,'/api/social/chat-history','POST',{friendCode:ap.friendCode})).friend.picture,photo);
await request(a,'/api/social/profile','PUT',{nickname:'New name'});assert.equal((await profile(a)).picture,photo);assert.equal((await request(a,'/api/account')).revision,0);
await request(b,'/api/social/friends','POST',{action:'block',friendCode:ap.friendCode});assert.equal((await read(b,photo)).status,403);
await set(a,{preset:'dog'});assert.equal(files.size,0);assert.equal((await read(a,photo)).status,404);assert.equal((await profile(b)).picture,'preset:cat');
assert.equal((await set(a,{preset:'cat'},{DB})).status,200,'presets work when photo storage is unavailable');assert.equal((await set(a,{imageData:dataUrl},{DB})).status,503);
failPut=true;assert.equal((await set(a,{imageData:dataUrl})).status,503);assert.equal((await profile(a)).picture,'preset:cat');failPut=false;
// Exercise crop/preview/save and authenticated photo hydration in the client module.
const nodes=new Map(),listeners={},images=[];let code=a,drawArgs,revoked=0,canvasSize,uploadBefore;
const node=selector=>{if(!nodes.has(selector))nodes.set(selector,{innerHTML:'',textContent:'',value:'',files:[],isConnected:true,disabled:false,hidden:false,setAttribute(k,v){this[k]=v},querySelectorAll(){return []}});return nodes.get(selector)};
const buttons=picturePresets.map(preset=>({...node(preset),dataset:{picturePreset:preset}}));
const root={isConnected:true,innerHTML:'',querySelector:node,querySelectorAll:selector=>selector==='[data-picture-preset]'?buttons:[]};
const ctx={console,Map,Uint8Array,URL:{createObjectURL:()=> 'blob:temporary',revokeObjectURL(){revoked++}},Image:class{naturalWidth=640;naturalHeight=480;set src(value){queueMicrotask(()=>this.onload())}},document:{createElement(name){assert.equal(name,'canvas');const canvas={width:0,height:0,getContext(){return {fillRect(){},drawImage(...args){drawArgs=args}}},toDataURL(type){assert.equal(type,'image/jpeg');canvasSize=[canvas.width,canvas.height];return dataUrl}};return canvas},querySelectorAll:()=>images},window:{addEventListener:(name,fn)=>listeners[name]=fn,AccountStore:{async social(path,method,body){const result=await request(code,path,method,body);if(result.status>=400){const error=new Error(result.error);error.status=result.status;throw error}return result}}}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(new URL('../public/profile-pictures.js',import.meta.url),'utf8'),ctx);const pictures=ctx.window.ProfilePictures;
await assert.rejects(()=>pictures.prepare({type:'image/svg+xml',size:100}));await assert.rejects(()=>pictures.prepare({type:'image/png',size:9*1024*1024}));
const processed=await pictures.prepare({type:'image/png',size:1000});assert.equal(processed,dataUrl);assert.deepEqual(canvasSize,[320,320]);assert.deepEqual(drawArgs.slice(1),[80,0,480,480,0,0,320,320]);assert.equal(revoked,1);
let saved;pictures.editor(root,await profile(a),async profile=>saved=profile);buttons.find(b=>b.dataset.picturePreset==='fox').onclick();assert(!node('#save-profile-picture').disabled);assert.equal((await profile(a)).picture,'preset:cat','preview alone must not change account');await node('#save-profile-picture').onclick();assert.equal(saved.picture,'preset:fox');
uploadBefore=putCount;node('#profile-picture-file').files=[{type:'image/png',size:1000}];await node('#profile-picture-file').onchange();assert.equal(putCount,uploadBefore);await node('#save-profile-picture').onclick();assert(saved.picture.startsWith('photo:'));assert.equal(putCount,uploadBefore+1);
const image={dataset:{profilePhoto:saved.picture},isConnected:true,hidden:true,removeAttribute(){this.src=''}};images.push(image);const host={querySelectorAll:()=>[image]};await pictures.hydrate(host);assert.equal(image.src,dataUrl);assert.equal(image.hidden,false);
assert(!pictures.markup({nickname:'<script>',picture:'https://bad.test/tracker'}).includes('https://bad.test'));assert(pictures.markup({nickname:'<script>',picture:'preset:dog'}).includes('&lt;script&gt;'));
listeners.storage({key:'smallsteps-account-v1'});assert.equal(image.hidden,true);assert.equal(image.src,'');code=c;await pictures.hydrate(host);assert.equal(image.hidden,true);assert.equal(pictures.getSelf(),null);
console.log('Passed preset choices, bounded photo uploads, square JPEG validation, private photo access, request/friend/block visibility, replacement cleanup, nickname/progress preservation, centered crop, preview-before-save, and account-switch cleanup.');

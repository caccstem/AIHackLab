import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import vm from 'node:vm';
import {accountApi} from '../lib/accounts-server.mjs';
const sqlite=new DatabaseSync(':memory:');sqlite.exec(fs.readFileSync(new URL('../drizzle/0000_clammy_lord_tyger.sql',import.meta.url),'utf8'));
const DB={prepare(sql){return {bind(...values){return {async run(){const result=sqlite.prepare(sql).run(...values);return {meta:{changes:Number(result.changes)}}},async first(){return sqlite.prepare(sql).get(...values)}}}}}};
async function request(path,method='GET',body,code){return accountApi(new Request('https://test.local'+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(code?{'X-SmallSteps-Code':code}:{})},...(body?{body:JSON.stringify(body)}:{})}),{DB})}
const create=async data=>{const response=await request('/api/accounts','POST',{data});assert.equal(response.status,201);return response.json()};
const a=await create({xp:80,avatarName:'Mochi'}),b=await create({xp:0});assert.notEqual(a.code,b.code);assert.equal((await request('/api/account')).status,401);
let response=await request('/api/account','GET',null,a.code);assert.deepEqual((await response.json()).data,{xp:80,avatarName:'Mochi'});
assert.equal((await request('/api/account','PUT',{data:{xp:90},revision:0},a.code)).status,200);
assert.equal((await request('/api/account','PUT',{data:{xp:1000},revision:0},a.code)).status,409);
assert.equal((await request('/api/account','PUT',{data:[],revision:1},a.code)).status,400);
assert.deepEqual((await (await request('/api/account','GET',null,b.code)).json()).data,{xp:0});
assert.equal((await request('/api/account','GET',null,a.code.slice(0,-1)+'z')).status,401);
assert(!JSON.stringify(sqlite.prepare('SELECT * FROM accounts').all()).includes(a.code));
const cross=await accountApi(new Request('https://test.local/api/accounts',{method:'POST',headers:{Origin:'https://bad.local','Content-Type':'application/json'},body:'{"data":{}}'}),{DB});assert.equal(cross.status,403);
const code=fs.readFileSync(new URL('../public/accounts.js',import.meta.url),'utf8');
const settle=async()=>{for(let i=0;i<30;i++)await new Promise(r=>setImmediate(r))};
function device(storage={},offline=false){const elements={},listeners={},timers=new Map();let n=0;const el=id=>elements[id]??={textContent:'',value:'',hidden:false,open:false,innerHTML:'',querySelector(){return {}},showModal(){this.open=true},close(){this.open=false},focus(){},select(){}};
 const ctx={console,AbortController,Blob,URL,confirm:()=>true,navigator:{clipboard:{writeText:async()=>{}}},location:{reload(){ctx.reloaded=true}},setTimeout(fn){timers.set(++n,fn);return n},clearTimeout(id){timers.delete(id)},localStorage:{getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=v,removeItem:k=>delete storage[k]},fetch:async(path,options)=>{if(ctx.offline)throw Error('offline');return accountApi(new Request('https://test.local'+path,options),{DB})},document:{getElementById:el,createElement:()=>({}),body:{appendChild(script){ctx.appLoaded=true;script.onload()}},addEventListener:(name,fn)=>listeners[name]=fn},offline};ctx.window=ctx;ctx.addEventListener=(name,fn)=>listeners[name]=fn;vm.createContext(ctx);vm.runInContext(code,ctx);return {ctx,storage,el,listeners}}
const first=device({'smallsteps-v1':JSON.stringify({xp:25,points:12,avatarName:'Bean'})});await settle();assert(first.ctx.appLoaded);const meta=JSON.parse(first.storage['smallsteps-account-v1']);assert(meta.code);assert.equal(JSON.parse(first.storage['smallsteps-v1']).xp,25);
first.ctx.AccountStore.save({xp:35,points:20,avatarName:'Bean'});first.el('account-button').onclick();await first.el('account-retry').onclick();assert.equal(JSON.parse(first.storage['smallsteps-account-v1']).pending,false);
const second=device({'smallsteps-account-v1':JSON.stringify({code:meta.code,revision:0,pending:false})});await settle();assert.equal(JSON.parse(second.storage['smallsteps-v1']).xp,35);
// Stale device retains its local changes, and cannot overwrite newer cloud progress.
first.ctx.AccountStore.save({xp:45});await first.el('account-retry').onclick();second.ctx.AccountStore.save({xp:50});second.el('account-button').onclick();await second.el('account-retry').onclick();assert(JSON.parse(second.storage['smallsteps-account-v1']).pending);assert.equal(JSON.parse(second.storage['smallsteps-v1']).xp,50);assert.equal((await (await request('/api/account','GET',null,meta.code)).json()).data.xp,45);
// Wrong-code login does not replace the current save.
first.el('account-code-input').value='wrong';await first.el('account-login').onsubmit({preventDefault(){},target:{querySelector:()=>({})}});assert(!first.ctx.reloaded);assert.equal(JSON.parse(first.storage['smallsteps-v1']).xp,45);
const guest=device({'smallsteps-v1':JSON.stringify({xp:75})},true);await settle();assert(guest.ctx.appLoaded);assert.equal(JSON.parse(guest.storage['smallsteps-v1']).xp,75);assert(!guest.storage['smallsteps-account-v1']);
// A shared-device account change locks the old tab against cross-account writes.
first.listeners.storage({key:'smallsteps-account-v1'});const before=first.storage['smallsteps-v1'];first.ctx.AccountStore.save({xp:999});assert.equal(first.storage['smallsteps-v1'],before);assert.equal(first.el('account-tab-lock').hidden,false);
console.log('Passed private unique codes, hash-only storage, authentication, isolated saves, revision conflicts, migration, cross-device restore, offline access, invalid login, and shared-tab protection.');

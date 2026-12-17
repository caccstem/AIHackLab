import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import vm from 'node:vm';
import {accountApi} from '../lib/accounts-server.mjs';
import {friendsApi} from '../lib/friends-server.mjs';
import {competitionApi,buildQuestions,matchPoints} from '../lib/competition-server.mjs';
import course from '../lib/competition-course.mjs';
const sqlite=new DatabaseSync(':memory:');for(const name of fs.readdirSync(new URL('../drizzle/',import.meta.url)).filter(n=>n.endsWith('.sql')).sort())sqlite.exec(fs.readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8').replaceAll('--> statement-breakpoint',''));
const DB={prepare(sql){return {bind(...args){return {async first(){return sqlite.prepare(sql).get(...args)},async all(){return {results:sqlite.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}}}}}}}};
const realNow=Date.now;let clock=realNow();Date.now=()=>clock;
async function request(code,path,method='POST',body){const req=new Request('https://test.local'+path,{method,headers:{...(code?{'X-SmallSteps-Code':code}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const response=await accountApi(req,{DB})||await friendsApi(req,{DB})||await competitionApi(req,{DB});return {status:response.status,...await response.json()}}
const api=(code,action,body={})=>request(code,'/api/social/competitions','POST',{action,...body});
async function create(nickname){const {code}=await request(null,'/api/accounts','POST',{data:{xp:42,points:12}});const {profile}=await request(code,'/api/social/profile','PUT',{nickname});return {code,...profile}}
try{
const [a,b,c]=await Promise.all([create('Mochi'),create('Sky'),create('Kit')]);
for(let lesson=0;lesson<course.length;lesson++){const questions=buildQuestions(lesson);assert.equal(questions.length,10);assert.equal(new Set(questions.map(q=>q.mode+q.cue)).size,10);assert.equal(new Set(questions.map(q=>q.mode)).size,3);for(const q of questions){assert.equal(q.options.length,4);assert.equal(new Set(q.options).size,4);assert(q.correctIndex>=0&&q.correctIndex<4)}}
assert(matchPoints(true,1000)>matchPoints(true,15000));assert.equal(matchPoints(true,20001),0);assert.equal(matchPoints(false,1),0);assert.equal(matchPoints(true,-100),150);
assert.equal((await api(null,'list')).status,401);assert.equal((await api(a.code,'create',{friendCode:b.friendCode,lesson:0,clientId:crypto.randomUUID()})).status,403);
await request(a.code,'/api/social/friends','POST',{action:'send',friendCode:b.friendCode});await request(b.code,'/api/social/friends','POST',{action:'accept',friendCode:a.friendCode});
const clientId=crypto.randomUUID();let result=await api(a.code,'create',{friendCode:b.friendCode,lesson:0,clientId});assert.equal(result.status,201);const id=result.match.id;
assert.equal((await api(a.code,'create',{friendCode:b.friendCode,lesson:0,clientId})).match.id,id);assert.equal((await api(a.code,'create',{friendCode:b.friendCode,lesson:1,clientId:crypto.randomUUID()})).status,409);
assert.equal((await api(a.code,'accept',{id})).status,409);assert.equal((await api(a.code,'start',{id})).status,409);assert.equal((await api(c.code,'get',{id})).status,404);
assert.equal((await api(c.code,'list')).matches.length,0);assert.equal((await api(b.code,'accept',{id})).match.status,'active');
const secret=JSON.parse(sqlite.prepare('SELECT questions FROM competitions WHERE id=?').get(id).questions);
let first=await api(a.code,'start',{id});assert.equal(first.question.index,0);assert(!JSON.stringify(first).includes('correctIndex'));assert(!JSON.stringify(first).includes('explanation'));assert(!JSON.stringify(first).includes('challenger_hash'));
clock+=1000;const same=await api(a.code,'question',{id});assert.equal(same.question.remainingMs,19000,'reopening cannot reset the deadline');assert.deepEqual(same.question.options,first.question.options);
const ownFirst=await api(a.code,'answer',{id,index:0,choice:secret[0].correctIndex,score:999999,elapsedMs:0});assert.equal(ownFirst.feedback.points,147);assert.equal(ownFirst.match.you.answered,1);
assert.equal((await api(a.code,'answer',{id,index:0,choice:(secret[0].correctIndex+1)%4})).match.you.score,147,'retries cannot score twice or change an answer');
assert.equal((await api(a.code,'answer',{id,index:2,choice:0})).status,409);
for(let i=1;i<10;i++){await api(a.code,'question',{id});clock+=i===1?21000:1000;result=await api(a.code,'answer',{id,index:i,choice:secret[i].correctIndex});if(i===1){assert.equal(result.feedback.points,0);assert(result.feedback.timedOut)}}
assert(result.match.you.finished);assert.equal(result.match.you.correct,9);assert.equal(result.match.opponent.score,null);assert.equal(result.match.winner,null);
const aScore=result.match.you.score;
const bFirst=await api(b.code,'start',{id});assert.deepEqual(bFirst.question.options,first.question.options);assert.equal(bFirst.question.cue,first.question.cue,'both friends get the same test');
for(let i=0;i<10;i++){if(i)await api(b.code,'question',{id});clock+=18000;result=await api(b.code,'answer',{id,index:i,choice:secret[i].correctIndex})}
assert.equal(result.match.status,'finished');assert(result.match.you.finished&&result.match.opponent.finished);assert.equal(result.match.opponent.score,aScore);assert.equal(result.match.winner,'friend','higher match points win');
assert.equal((await request(a.code,'/api/account','GET')).revision,0);assert.deepEqual((await request(a.code,'/api/account','GET')).data,{xp:42,points:12});
assert.equal((await api(a.code,'list')).matches[0].winner,'you');assert.equal((await api(a.code,'start',{id})).question,null);
const second=(await api(a.code,'create',{friendCode:b.friendCode,lesson:7,clientId:crypto.randomUUID()})).match;
assert.equal((await api(b.code,'cancel',{id:second.id})).status,409);assert.equal((await api(b.code,'decline',{id:second.id})).match.status,'declined');
const third=(await api(a.code,'create',{friendCode:b.friendCode,lesson:0,clientId:crypto.randomUUID()})).match;assert.equal((await api(a.code,'cancel',{id:third.id})).match.status,'cancelled');
const fourth=(await api(a.code,'create',{friendCode:b.friendCode,lesson:0,clientId:crypto.randomUUID()})).match;clock+=8*86400000;assert.equal((await api(b.code,'accept',{id:fourth.id})).status,409);assert.equal((await api(a.code,'get',{id:fourth.id})).match.status,'expired');
const fifth=(await api(a.code,'create',{friendCode:b.friendCode,lesson:0,clientId:crypto.randomUUID()})).match;await api(b.code,'accept',{id:fifth.id});await api(a.code,'start',{id:fifth.id});await request(b.code,'/api/social/friends','POST',{action:'block',friendCode:a.friendCode});assert.equal((await api(a.code,'question',{id:fifth.id})).status,403);assert.equal((await api(a.code,'answer',{id:fifth.id,index:0,choice:0})).status,403);assert.equal((await api(a.code,'list')).matches.length,0);
// Front-end timeout/feedback/result flow against an accepted competition.
await request(b.code,'/api/social/friends','POST',{action:'unblock',friendCode:a.friendCode});await request(a.code,'/api/social/friends','POST',{action:'send',friendCode:b.friendCode});await request(b.code,'/api/social/friends','POST',{action:'accept',friendCode:a.friendCode});
const nodes=new Map(),intervals=new Map(),timers=new Map(),listeners={};let n=0;
const el=selector=>{if(!nodes.has(selector))nodes.set(selector,{innerHTML:'',textContent:'',value:'',disabled:false,style:{},setAttribute(){},classList:{toggle(){},add(){}},querySelector:selector=>el(selector),querySelectorAll(selector){if(selector==='[data-competition-choice]')return [0,1,2,3].map(i=>Object.assign(el('choice-'+i),{dataset:{competitionChoice:String(i)}}));return []}});return nodes.get(selector)};
const dialog={open:false,innerHTML:'',querySelector:el,showModal(){this.open=true},close(){this.open=false;this.onclose?.()}};
const ctx={console,crypto,performance:{now:()=>clock},Map,Number,confirm:()=>true,setInterval(fn){intervals.set(++n,fn);return n},clearInterval(id){intervals.delete(id)},setTimeout(fn){timers.set(++n,fn);return n},clearTimeout(id){timers.delete(id)},document:{visibilityState:'visible',getElementById:id=>id==='competition-dialog'?dialog:null,addEventListener:(name,fn)=>listeners[name]=fn},window:{addEventListener:(name,fn)=>listeners[name]=fn,AccountStore:{async social(path,method,body){const response=await request(a.code,path,method,body);if(response.status>=400){const error=new Error(response.error);error.status=response.status;throw error}return response}}}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(new URL('../public/competitions.js',import.meta.url),'utf8'),ctx);const settle=async()=>{for(let i=0;i<40;i++)await new Promise(r=>setImmediate(r))};
ctx.window.FriendCompetitions.open(fifth.id);await settle();assert(dialog.open);el('#competition-start').onclick();await settle();assert(el('#competition-content').innerHTML.includes('competition-question'));
clock+=21000;for(const fn of [...intervals.values()])fn();await settle();assert(el('#competition-feedback').innerHTML.includes('Time’s up'));assert(el('#competition-feedback').innerHTML.includes('0 points'));
el('#competition-next').onclick();await settle();const next=JSON.parse(sqlite.prepare('SELECT questions FROM competitions WHERE id=?').get(fifth.id).questions)[1];clock+=1000;el('choice-'+next.correctIndex).onclick();await settle();assert(el('#competition-feedback').innerHTML.includes('Correct! +147'));
el('#competition-close').onclick();assert(!dialog.open);assert.equal(intervals.size,0);ctx.window.FriendCompetitions.open(fifth.id);await settle();listeners.storage({key:'smallsteps-account-v1'});assert(!dialog.open);assert.equal(el('#competition-content').innerHTML,'');assert.equal(intervals.size,0);
ctx.window.FriendCompetitions.open(id);await settle();assert(el('#competition-content').innerHTML.includes('You won!'));assert(el('#competition-content').innerHTML.includes('FINAL RESULTS'));el('#competition-close').onclick();
await request(a.code,'/api/social/friends','POST',{action:'send',friendCode:c.friendCode});await request(c.code,'/api/social/friends','POST',{action:'accept',friendCode:a.friendCode});
const hub={isConnected:true,innerHTML:'',querySelector:el};ctx.document.getElementById=name=>name==='competition-dialog'?dialog:name==='friend-competitions-root'?hub:null;
await ctx.window.FriendCompetitions.render(hub,{friends:[c],onRequests(){}});assert(hub.innerHTML.includes('Friend competitions'));el('#competition-friend').value=c.friendCode;el('#competition-lesson').value='0';await el('#competition-create').onsubmit({preventDefault(){}});await settle();assert(dialog.open);assert(el('#competition-content').innerHTML.includes('Waiting for your friend'));assert((await api(c.code,'list')).matches.some(match=>!match.isChallenger&&match.status==='pending'));el('#competition-close').onclick();hub.isConnected=false;listeners.storage({key:'smallsteps-account-v1'});
console.log('Passed identical mixed tests, accepted-friend invitations, server deadlines and speed scoring, timeout handling, no client-forged points, idempotent answers, private results, completion/winner, expiry/cancel/decline, block revocation, unchanged learning saves, and client timer/feedback flow.');
}finally{Date.now=realNow}

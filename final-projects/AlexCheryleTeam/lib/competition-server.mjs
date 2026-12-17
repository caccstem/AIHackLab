import {accountIdentity} from './accounts-server.mjs';
import course from './competition-course.mjs';
export const QUESTION_MS=20000,QUESTION_COUNT=10,CHALLENGE_MS=7*86400000;
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const shuffle=items=>{const result=[...items];for(let i=result.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[result[i],result[j]]=[result[j],result[i]]}return result};
export function buildQuestions(lesson){
 const words=course[lesson].words,candidates=[];
 for(const word of words)for(const mode of ['meaning','pinyin','characters']){
  const field=mode==='meaning'?'en':mode==='pinyin'?'py':'zh',answer=word[field];
  const distractors=shuffle([...new Set(words.map(w=>w[field]))].filter(value=>value!==answer)).slice(0,3);
  if(distractors.length<3)continue;const options=shuffle([answer,...distractors]);
  candidates.push({mode,cue:mode==='characters'?word.en:word.zh,options,correctIndex:options.indexOf(answer),explanation:word.zh+' · '+word.py+' — '+word.en});
 }
 const mixed=shuffle(candidates),required=['meaning','pinyin','characters'].map(mode=>mixed.find(q=>q.mode===mode)).filter(Boolean);return shuffle([...required,...mixed.filter(q=>!required.includes(q)).slice(0,QUESTION_COUNT-required.length)]);
}
export function matchPoints(correct,elapsed){const spent=Math.max(0,elapsed);return correct&&spent<=QUESTION_MS?100+Math.floor(50*Math.max(0,QUESTION_MS-spent)/QUESTION_MS):0}
const rowRun=(db,id,hash)=>db.prepare('SELECT * FROM competition_runs WHERE run_key=?').bind(id+':'+hash).first();
async function publicMatch(db,row,hash){
 const other=hash===row.challenger_hash?row.opponent_hash:row.challenger_hash;
 const friend=await db.prepare('SELECT nickname,friend_code,picture FROM profiles WHERE account_hash=?').bind(other).first();
 const {results}=await db.prepare('SELECT player_hash,next_index,score,correct,elapsed_ms,finished_at FROM competition_runs WHERE competition_id=?').bind(row.id).all();
 const mine=results.find(run=>run.player_hash===hash),theirs=results.find(run=>run.player_hash===other),both=!!mine?.finished_at&&!!theirs?.finished_at;
 const summary=(run,reveal)=>({started:!!run,finished:!!run?.finished_at,answered:run?.next_index||0,score:reveal?(run?.score||0):null,correct:reveal?(run?.correct||0):null,elapsedMs:reveal?(run?.elapsed_ms||0):null});
 let winner=null;if(both){const difference=mine.score-theirs.score||mine.correct-theirs.correct||theirs.elapsed_ms-mine.elapsed_ms;winner=difference>0?'you':difference<0?'friend':'draw'}
 return {id:row.id,lesson:row.lesson,lessonTitle:course[row.lesson].title,createdAt:row.created_at,status:!['finished','declined','cancelled'].includes(row.status)&&Date.now()-row.created_at>CHALLENGE_MS?'expired':row.status,isChallenger:hash===row.challenger_hash,friend:{nickname:friend.nickname,friendCode:friend.friend_code,picture:friend.picture},you:summary(mine,true),opponent:summary(theirs,both),winner,questionCount:QUESTION_COUNT,questionMs:QUESTION_MS};
}
export async function competitionApi(request,env){
 if(new URL(request.url).pathname!=='/api/social/competitions')return null;
 if(request.method!=='POST')return reply({error:'Method not allowed.'},405);
 if(request.headers.get('Origin')&&request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Request not allowed.'},403);
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'JSON required.'},415);
 if(Number(request.headers.get('Content-Length'))>4096)return reply({error:'Request too large.'},413);
 if(!env.DB)return reply({error:'Competitions are temporarily unavailable.'},503);
 try{
  const db=env.DB,hash=await accountIdentity(request,env);if(!hash)return reply({error:'Open your saved account to compete with friends.'},401);
  if(!await db.prepare('SELECT 1 AS present FROM profiles WHERE account_hash=?').bind(hash).first())return reply({error:'Save a nickname before competing.'},403);
  const raw=await request.text();if(raw.length>4096)return reply({error:'Request too large.'},413);const body=JSON.parse(raw),action=body?.action;
  if(action==='list'){
   const {results}=await db.prepare("SELECT c.* FROM competitions c JOIN friendships f ON f.pair_key=c.pair_key AND f.status='accepted' WHERE c.challenger_hash=? OR c.opponent_hash=? ORDER BY c.created_at DESC LIMIT 20").bind(hash,hash).all();
   const matches=[];for(const row of results)matches.push(await publicMatch(db,row,hash));
   return reply({matches,lessons:course.map((level,id)=>({id,title:level.title,topic:level.topic})),questionCount:QUESTION_COUNT,questionMs:QUESTION_MS});
  }
  let row;
  if(action==='create'){
   if(!Number.isInteger(body.lesson)||body.lesson<0||body.lesson>=course.length||typeof body.clientId!=='string'||!/^[a-zA-Z0-9-]{16,80}$/.test(body.clientId))return reply({error:'Choose a lesson and try again.'},400);
   const friendCode=typeof body.friendCode==='string'?body.friendCode.trim().toUpperCase():'';
   const friend=await db.prepare('SELECT account_hash FROM profiles WHERE friend_code=?').bind(friendCode).first();
   if(!friend||friend.account_hash===hash)return reply({error:'Choose an accepted friend to challenge.'},403);
   const pair=[hash,friend.account_hash].sort().join(':');
   if(!await db.prepare("SELECT pair_key FROM friendships WHERE pair_key=? AND status='accepted'").bind(pair).first())return reply({error:'Competitions are available only between accepted friends.'},403);
   const existing=await db.prepare('SELECT * FROM competitions WHERE challenger_hash=? AND client_id=?').bind(hash,body.clientId).first();
   if(existing)return existing.opponent_hash===friend.account_hash&&existing.lesson===body.lesson?reply({match:await publicMatch(db,existing,hash)}):reply({error:'This challenge was already created. Refresh to start a different one.'},409);
   const questions=buildQuestions(body.lesson);if(questions.length!==QUESTION_COUNT)return reply({error:'This lesson is not ready for a competition.'},400);
   const id=crypto.randomUUID(),now=Date.now();
   const result=await db.prepare("INSERT OR IGNORE INTO competitions (id,pair_key,challenger_hash,opponent_hash,client_id,lesson,questions,status,created_at) SELECT ?,?,?,?,?,?,?,'pending',? WHERE EXISTS (SELECT 1 FROM friendships WHERE pair_key=? AND status='accepted') AND NOT EXISTS (SELECT 1 FROM competitions WHERE pair_key=? AND status IN ('pending','active') AND created_at>?) AND (SELECT COUNT(*) FROM competitions WHERE challenger_hash=? AND created_at>?)<20").bind(id,pair,hash,friend.account_hash,body.clientId,body.lesson,JSON.stringify(questions),now,pair,pair,now-CHALLENGE_MS,hash,now-86400000).run();
   row=await db.prepare('SELECT * FROM competitions WHERE challenger_hash=? AND client_id=?').bind(hash,body.clientId).first();
   if(!row)return reply({error:'You already have an unfinished challenge with this friend, or have sent 20 challenges today. Refresh your competitions.'},409);
   return reply({match:await publicMatch(db,row,hash)},result.meta.changes===1?201:200);
  }
  if(!['get','accept','decline','cancel','start','question','answer'].includes(action)||typeof body.id!=='string')return reply({error:'Unknown competition action.'},400);
  row=await db.prepare('SELECT * FROM competitions WHERE id=? AND (challenger_hash=? OR opponent_hash=?)').bind(body.id,hash,hash).first();
  if(!row)return reply({error:'Competition not found.'},404);
  if(!await db.prepare("SELECT pair_key FROM friendships WHERE pair_key=? AND status='accepted'").bind(row.pair_key).first())return reply({error:'This friend connection is no longer available.'},403);
  if(action==='get')return reply({match:await publicMatch(db,row,hash)});
  if(Date.now()-row.created_at>CHALLENGE_MS&&row.status!=='finished')return reply({error:'This challenge expired. Start a new competition with your friend.'},409);
  if(['accept','decline','cancel'].includes(action)){
   if(row.status!=='pending'||(action==='cancel'?hash!==row.challenger_hash:hash!==row.opponent_hash))return reply({error:'This invitation changed. Refresh your competitions.'},409);
   const status=action==='accept'?'active':action==='decline'?'declined':'cancelled';
   const result=await db.prepare("UPDATE competitions SET status=? WHERE id=? AND status='pending' AND EXISTS (SELECT 1 FROM friendships WHERE pair_key=? AND status='accepted')").bind(status,row.id,row.pair_key).run();
   if(result.meta.changes!==1)return reply({error:'This invitation changed. Refresh your competitions.'},409);
   row.status=status;return reply({match:await publicMatch(db,row,hash)});
  }
  if(row.status==='finished')return reply({match:await publicMatch(db,row,hash),question:null});
  if(row.status!=='active')return reply({error:'Your friend must accept the challenge before either test can start.'},409);
  const questions=JSON.parse(row.questions),runKey=row.id+':'+hash;
  if(action==='start')await db.prepare("INSERT OR IGNORE INTO competition_runs (run_key,competition_id,player_hash) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM competitions WHERE id=? AND status='active') AND EXISTS (SELECT 1 FROM friendships WHERE pair_key=? AND status='accepted')").bind(runKey,row.id,hash,row.id,row.pair_key).run();
  let run=await rowRun(db,row.id,hash);
  if(!run)return reply({error:'Choose Start timed test before answering.'},409);
  if(run.finished_at)return reply({match:await publicMatch(db,row,hash),question:null});
  if(action==='start'||action==='question'){
   if(run.current_started_at===null){await db.prepare("UPDATE competition_runs SET current_started_at=? WHERE run_key=? AND next_index=? AND current_started_at IS NULL AND finished_at IS NULL AND EXISTS (SELECT 1 FROM friendships WHERE pair_key=? AND status='accepted')").bind(Date.now(),runKey,run.next_index,row.pair_key).run();run=await rowRun(db,row.id,hash)}
   if(run.current_started_at===null)return reply({error:'This question is no longer available.'},409);
   const question=questions[run.next_index];return reply({match:await publicMatch(db,row,hash),question:{index:run.next_index,mode:question.mode,cue:question.cue,options:question.options,remainingMs:Math.max(0,QUESTION_MS-(Date.now()-run.current_started_at)),timeLimitMs:QUESTION_MS}});
  }
  const index=body.index;if(!Number.isInteger(index)||index<0||index>=QUESTION_COUNT)return reply({error:'Invalid question.'},400);
  const feedback=async current=>({match:await publicMatch(db,row,hash),feedback:JSON.parse(current.answers)[index]});
  if(index<run.next_index)return reply(await feedback(run));
  if(index!==run.next_index||run.current_started_at===null)return reply({error:'Open the current question before answering.'},409);
  const question=questions[index],choice=body.choice;
  if(choice!==null&&(!Number.isInteger(choice)||choice<0||choice>=question.options.length))return reply({error:'Choose one of the answers.'},400);
  const elapsed=Math.max(0,Date.now()-run.current_started_at),correct=choice!==null&&choice===question.correctIndex&&elapsed<=QUESTION_MS,gained=matchPoints(correct,elapsed);
  const record={index,choice,correct,points:gained,timedOut:elapsed>QUESTION_MS||choice===null,elapsedMs:Math.min(elapsed,QUESTION_MS),correctIndex:question.correctIndex,explanation:question.explanation};
  const answers=[...JSON.parse(run.answers),record],finished=index===QUESTION_COUNT-1?Date.now():null;
  const result=await db.prepare("UPDATE competition_runs SET next_index=next_index+1,score=score+?,correct=correct+?,elapsed_ms=elapsed_ms+?,answers=?,current_started_at=NULL,finished_at=? WHERE run_key=? AND next_index=? AND current_started_at=? AND finished_at IS NULL AND EXISTS (SELECT 1 FROM friendships WHERE pair_key=? AND status='accepted')").bind(gained,correct?1:0,record.elapsedMs,JSON.stringify(answers),finished,runKey,index,run.current_started_at,row.pair_key).run();
  run=await rowRun(db,row.id,hash);
  if(result.meta.changes!==1&&run.next_index<=index)return reply({error:'This question changed. Reopen the competition to continue.'},409);
  if(run.finished_at){await db.prepare("UPDATE competitions SET status='finished' WHERE id=? AND status='active' AND (SELECT COUNT(*) FROM competition_runs WHERE competition_id=? AND finished_at IS NOT NULL)=2").bind(row.id,row.id).run();row=await db.prepare('SELECT * FROM competitions WHERE id=?').bind(row.id).first()}
  return reply(await feedback(run));
 }catch(error){return reply({error:error instanceof SyntaxError?'Invalid competition request.':'Competition could not connect. Refresh and try again; saved answers are kept.'},error instanceof SyntaxError?400:503)}
}

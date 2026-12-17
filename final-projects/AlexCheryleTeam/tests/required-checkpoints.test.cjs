const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');const built=path.resolve(__dirname,'../public'),appDir=fs.existsSync(built)?built:path.resolve(__dirname,'..'),els={};const el=s=>els[s]??={innerHTML:'',textContent:'',value:'',hidden:false,style:{},classList:{toggle(){},add(){}},querySelectorAll(){return []},addEventListener(){},showModal(){this.open=true},close(){this.open=false}};let saved=null;const c={assert,Math,Date,Promise,Array,setTimeout(){},document:{querySelector:el,querySelectorAll:()=>[],addEventListener(){}},window:{addEventListener(){}},localStorage:{getItem:()=>saved,setItem:(k,v)=>saved=v}};vm.createContext(c);for(const file of ['basics.js','checkpoints.js','streak-goals.js','pinyin-input.js','app.js'])vm.runInContext(fs.readFileSync(path.join(appDir,file),'utf8'),c);const run=s=>vm.runInContext(s,c);
run(`{
function regular(){const s={i:0,index:12,queue:Array(12).fill(words[0]),results:Array(12).fill('correct'),correct:12,score:0,bestCombo:0,focusWords:levels[0].words.slice(0,3)};settleQuest(s)}
const mastery=JSON.stringify(state.wordSkills);
for(let tier=1;tier<=3;tier++){
 regular();regular();assert(!checkpointReady(0));regular();assert(checkpointReady(0));assert(!checkpointCard(0,true).includes('Do another regular quest'));
 start(0);assert(session===null);assert($('#lesson-content').innerHTML.includes('required before continuing'));
 assert(!startFinalExam(0));assert(session===null);assert(!isLevelComplete(0));
 assert(beginConversationCheckpoint(0,checkpointTargets(0)));advanceLessonQuestion();assert(session.index===0&&!session.results.length);
 for(let j=0;j<6;j++){
 if(session.mode==='spokenResponse'){assert(!$('#lesson-content').innerHTML.includes('Skip all speaking'));assert($('#lesson-content').innerHTML.includes('Type this reply instead'));advanceLessonQuestion();assert(session.index===j);$('#checkpoint-type').onclick();assert(session.mode==='typedResponse')}
 $('#chinese-response').value='wrong';$('#chinese-response-form').onsubmit({preventDefault(){}});assert(!session.answered);
 $('#chinese-response').value=session.queue[session.index].zh;$('#chinese-response-form').onsubmit({preventDefault(){}});assert(session.answered);advanceLessonQuestion();
 }
 assert(checkpointProgress(0).completed===tier);assert(!checkpointReady(0));assert(JSON.stringify(state.wordSkills)===mastery);
 if(tier<3){start(0);assert(!session.isConversation)}
}
assert(checkpointsComplete(0));assert(!checkpointReady(0));
for(const w of vocabularyWords(levels[0]))state.wordSkills[w.id]={meaning:true,characters:true,writing:true,pinyin:true,pronunciation:true};assert(!isLevelComplete(0));assert(startFinalExam(0));session.index=session.queue.length;session.results=session.queue.map(()=> 'correct');assert(settleFinalExam(session).passed);assert(isLevelComplete(0));assert(levelProgress(levels[0]).percent===100);
const tasks=finalExamTasks(levels[1]),forged={i:1,index:tasks.length,queue:tasks.map(t=>t.word),results:tasks.map(()=> 'correct')};assert(!settleFinalExam(forged).passed);assert(!startFinalExam(1));
}`);
console.log('Passed required checkpoints at 3/6/9 quests, blocked regular/final bypasses, no skipping unanswered replies, typed microphone fallback, all three needed for completion, no vocabulary mastery from checkpoints, and final reward gate.');

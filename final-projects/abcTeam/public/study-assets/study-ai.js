'use strict';
(()=>{
const panel=document.getElementById('study-ai');
panel.innerHTML=`
 <div class="study-ai-header">
  <h2>AI Study Studio</h2>
  <label>AI provider<select id="ai-provider"><option value="local">Browser AI</option><option value="hosted" disabled>Site AI service</option></select></label>
 </div>
 <div id="ai-local-setup">
  <div><h3>Browser model</h3><p>Download once per browser. A GPU is faster, but Browser AI can also run on your CPU.</p></div>
  <button type="button" id="ai-download">Download model</button>
  <progress id="ai-model-progress" max="1" hidden></progress>
  <p id="ai-local-status" role="status"></p>
 </div>
 <div class="study-ai-forms">
  <form id="ai-materials">
   <h3>Create study materials</h3>
   <label>Paste study material<textarea name="text" maxlength="50000" rows="5" placeholder="Paste class notes, readings, or a study packet"></textarea></label>
   <div><label>Upload files<input type="file" name="files" multiple accept=".pdf,.docx,.pptx,.xlsx,.txt,.md,.csv" aria-describedby="ai-file-hint"></label>
   <small id="ai-file-hint">Up to 3 files, 2 MB each. PDF, Word, PowerPoint, Excel, text, Markdown, or CSV.</small></div>
   <label id="ai-link-field">Public links<textarea name="links" rows="2" maxlength="7550" placeholder="One link per line, up to 5"></textarea></label>
   <fieldset><legend>Choose one output</legend>
    <label><input type="radio" name="output" value="notes"> Detailed notes</label>
    <label><input type="radio" name="output" value="cards" checked> Flashcards</label>
    <label><input type="radio" name="output" value="problems"> Practice problems</label>
    <label><input type="radio" name="output" value="guide"> Study guide</label>
   </fieldset>
   <label>Extra instructions<textarea name="instructions" maxlength="2000" rows="2" placeholder="Focus on key terms, or include practice questions"></textarea></label>
   <small>Browser AI reads your material on this device. The site AI service sends it to the configured provider.</small>
   <div class="study-ai-actions"><button class="primary" type="submit">Generate flashcards</button><button type="button" data-ai-cancel hidden>Cancel</button></div>
   <div class="study-ai-draft-progress" data-draft-progress hidden>
    <strong data-draft-phase></strong><progress data-draft-bar aria-label="Current draft progress"></progress>
    <div class="study-ai-progress-detail"><span data-draft-detail></span><time data-draft-elapsed></time></div>
   </div>
   <p role="status"></p>
  </form>
  <form id="ai-plan">
   <h3>Plan your study time</h3>
   <p class="study-ai-schedule-link">Uses availability from <button type="button" data-go="my-schedule">My Schedule</button> and events from <button type="button" data-go="planner">Tasks &amp; Planner</button>.</p>
   <label>Additional availability or commitments<textarea name="availability" maxlength="6000" rows="5" placeholder="Free Monday and Wednesday 4–6 pm. Biology exam Friday at 10 am. Include any deadlines that aren’t already in my planner."></textarea></label>
   <div class="study-ai-dates">
    <label>Start date<input type="date" name="from" required></label>
    <label>End date<input type="date" name="through" required></label>
   </div>
   <label><input type="checkbox" name="includeTasks" checked> Include my upcoming personal planner deadlines</label>
   <label>Extra instructions<textarea name="instructions" maxlength="2000" rows="2" placeholder="Use 25-minute sessions and leave Friday evenings free"></textarea></label>
   <small>Browser AI reads your schedule on this device. The site AI service sends it to the configured provider.</small>
   <div class="study-ai-actions"><button class="primary" type="submit">Draft a study plan</button><button type="button" data-ai-cancel hidden>Cancel</button></div>
   <div class="study-ai-draft-progress" data-draft-progress hidden>
    <strong data-draft-phase></strong><progress data-draft-bar aria-label="Current draft progress"></progress>
    <div class="study-ai-progress-detail"><span data-draft-detail></span><time data-draft-elapsed></time></div>
   </div>
   <p role="status"></p>
  </form>
 </div>
 <div id="ai-results" hidden></div>`;

const materials=panel.querySelector('#ai-materials'),plan=panel.querySelector('#ai-plan');
const results=panel.querySelector('#ai-results');

for(const button of panel.querySelectorAll('[data-go]'))button.onclick=()=>go(button.dataset.go);
const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
const provider=panel.querySelector('#ai-provider'),setup=panel.querySelector('#ai-local-setup');
const connection=panel.querySelector('#ai-local-status');
const model='Llama-3.2-1B-Instruct-q4f32_1-MLC';
const engineURL='https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/lib/index.js';
const download=panel.querySelector('#ai-download'),progress=panel.querySelector('#ai-model-progress');
let config,enginePromise,libraryPromise,adapterPromise,cached=false;
const cpuCacheKey='study-grove-ai-cpu-ready';
function gpuAdapter(){
 return adapterPromise??=navigator.gpu?.requestAdapter().catch(()=>null)||Promise.resolve(null);
}
function hasDownloadedCPU(){
 try{return localStorage.getItem(cpuCacheKey)==='true'}catch{return false}
}
function rememberCPU(){
 try{localStorage.setItem(cpuCacheKey,'true')}catch{}
}
const local=()=>provider.value==='local';
const textOnly=()=>local()||config?.provider==='ollama';
function syncProvider(){
 const limited=textOnly();
 setup.hidden=!local();
 materials.elements.files.accept=limited?'.txt,.md,.csv':'.pdf,.docx,.pptx,.xlsx,.txt,.md,.csv';
 materials.elements.links.disabled=limited;
 panel.querySelector('#ai-link-field').hidden=limited;
 materials.elements.links.placeholder=limited?'Paste the relevant text from the link into the material box.':'One link per line, up to 5';
 panel.querySelector('#ai-file-hint').textContent=local()
  ?'TXT, Markdown, or CSV. Keep each request to a short excerpt.'
  :limited?'Up to 3 TXT, Markdown, or CSV files, 75 KB total.'
  :'Up to 3 files, 2 MB each. PDF, Word, PowerPoint, Excel, text, Markdown, or CSV.';
}
provider.onchange=syncProvider;
syncProvider();
async function loadConfig(){
 if(!config){
  const response=await fetch('/api/study-ai',{cache:'no-store'});
  if(!response.ok)throw Error('Could not load AI Studio settings. Sign in and try again.');
  config=await response.json();
 }
 return config;
}
function browserLibrary(){
 return libraryPromise??=import(engineURL).catch(()=>{
  libraryPromise=null;
  throw Error('Could not load the browser AI runtime. Check your internet connection and try again.');
 });
}
function showReady(text){
 download.textContent='Model ready';
 download.disabled=true;
 connection.textContent=text;
}
document.addEventListener('study-tab-change',async event=>{
 if(event.detail.tab!=='study-ai'||window.studyOfflinePage)return;
 try{
  const settings=await loadConfig();
  provider.options[1].disabled=settings.provider==='unconfigured';
  syncProvider();
  const adapter=await gpuAdapter();
  if(!enginePromise&&((adapter&&await (await browserLibrary()).hasModelInCache(model))||hasDownloadedCPU())){
   cached=true;
   showReady('Model is already downloaded. You can generate now.');
  }else if(!adapter&&!enginePromise){
   connection.textContent='No GPU available. Download the CPU model to use Browser AI on this device.';
   download.textContent='Download CPU model';
  }
 }catch(error){if(!enginePromise)connection.textContent=error.message}
});
function createCPUModel(){
 const worker=new Worker('/study-assets/study-ai-cpu-worker.js',{type:'module'});
 let serial=0;
 const pending=new Map();
 const stop=error=>{
  worker.terminate();
  for(const job of [...pending.values()])job.finish(error);
  enginePromise=null;
  if(cached)showReady('Model downloaded. Ready for another request.');
  else download.disabled=false;
 };
 worker.onmessage=({data})=>{
  const job=pending.get(data.id);
  if(!job)return;
  if(Number.isFinite(data.progress)){
   progress.value=Math.max(0,Math.min(1,data.progress));
   job.touch();return;
  }
  if(data.phase==='reading'||Number.isInteger(data.tokens)){job.update(data);return}
  job.finish(data.error?Error(data.error):null,data.value);
 };
 worker.onerror=()=>stop(Error('The CPU model could not start. Check your connection and browser storage.'));
 const send=(type,{messages,maxTokens,signal,onProgress}={})=>new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(signal.reason);return}
  const id=++serial,started=Date.now();
  let timeout,partial='';
  const cancel=()=>stop(signal.reason);
  function touch(){
   clearTimeout(timeout);
   const idleLimit=type==='generate'?90000:120000;
   const totalLimit=type==='generate'?300000:600000;
   timeout=setTimeout(()=>{
    const error=new DOMException(type==='generate'
     ?'CPU generation stopped responding. Try a short excerpt or one output at a time.'
     :'The CPU model stopped downloading or loading. Check your connection and try again.','TimeoutError');
    error.partial=partial;
    stop(error);
   },Math.max(0,Math.min(idleLimit,totalLimit-(Date.now()-started))));
  }
  pending.set(id,{touch,update(data){
   if(typeof data.partial==='string')partial=data.partial;
   touch();onProgress?.(data);
  },finish(error,value){
   clearTimeout(timeout);
   signal?.removeEventListener('abort',cancel);
   pending.delete(id);
   if(error)reject(error);else resolve(value);
  }});
  touch();
  signal?.addEventListener('abort',cancel,{once:true});
  worker.postMessage({id,type,messages,maxTokens});
 });
 return send('load').then(()=>{
  rememberCPU();
  return {kind:'cpu',generate:(messages,options)=>send('generate',{...options,messages})};
 }).catch(error=>{worker.terminate();throw error});
}
async function createGPUModel(){
 const library=await browserLibrary();
 const worker=new Worker('/study-assets/study-ai-worker.js',{type:'module'});
 const engine=await new Promise((resolve,reject)=>{
  worker.addEventListener('error',()=>reject(Error('The browser AI worker could not start.')),{once:true});
  library.CreateWebWorkerMLCEngine(worker,model,{
   initProgressCallback:report=>{
    if(Number.isFinite(report.progress))progress.value=Math.max(0,Math.min(1,report.progress));
    connection.textContent=(cached?'Loading model':'Preparing model')+' · '+Math.round(progress.value*100)+'%';
   }
  }).then(resolve,reject);
 }).catch(error=>{worker.terminate();throw error});
 return {kind:'gpu',engine};
}
function loadModel(){
 if(!enginePromise){
  download.disabled=true;
  progress.hidden=false;
  progress.removeAttribute('value');
  connection.textContent=cached?'Loading the downloaded model…':'Downloading the model…';
  enginePromise=(async()=>{
   const adapter=await gpuAdapter();
   let loaded;
   if(adapter){
    try{loaded=await createGPUModel()}catch{
     connection.textContent='The GPU model could not start. Loading the CPU model…';
    }
   }else{
    connection.textContent=cached?'Loading the CPU model…':'Downloading the CPU model…';
   }
   loaded??=await createCPUModel();
   cached=true;
   showReady(loaded.kind==='cpu'?'Ready. CPU generation can take longer.':'Ready to generate on this device.');
   return loaded;
  })().catch(error=>{
   enginePromise=null;
   download.disabled=false;
   connection.textContent=error.message||'Could not load the model. Check storage and available memory.';
   throw error;
  }).finally(()=>{progress.hidden=true});
 }
 return enginePromise;
}
download.onclick=async()=>{
 try{await loadModel()}catch(error){connection.textContent=error.message}
};

const cleanText=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
function localResult(result,request){
 const title=cleanText(result?.title,60)||'AI study draft',remarks=cleanText(result?.remarks,2000);
 if(request.mode==='materials'){
  const cards=(Array.isArray(result?.cards)?result.cards:[]).slice(0,36)
   .map(window.StudyCardFormats.tidy).filter(Boolean);
  return {title,remarks,cards:request.outputs.includes('cards')?cards:[],
   guide:request.outputs.includes('guide')?cleanText(result?.guide,11000):'',
   notes:request.outputs.includes('notes')?cleanText(result?.notes,9000):'',
   problems:request.outputs.includes('problems')?cleanProblems(result?.problems):[],sources:[]};
 }
 const validTime=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
 const validEnd=value=>value==='24:00'||validTime.test(value);
 const sorted=(Array.isArray(result?.sessions)?result.sessions:[]).slice(0,40)
  .map(row=>({title:cleanText(row?.title,120),date:cleanText(row?.date,10),
   start:cleanText(row?.start,5),end:cleanText(row?.end,5),details:cleanText(row?.details,500)}))
  .filter(row=>row.title&&/^\d{4}-\d{2}-\d{2}$/.test(row.date)&&row.date>=request.from&&row.date<=request.through&&
   validTime.test(row.start)&&validEnd(row.end)&&row.start<row.end&&
   (row.date!==request.from||row.start>=request.localTime)&&
   (!request.windows||request.windows.some(window=>window.date===row.date&&window.start<=row.start&&window.end>=row.end))&&
   !request.events?.some(event=>event.type!=='Deadline'&&event.date===row.date&&
    (!event.start||(row.start<event.end&&event.start<row.end))))
  .sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
 const sessions=[];
 for(const row of sorted){
  const previous=sessions.at(-1);
  if(previous?.date!==row.date||previous.end<=row.start)sessions.push(row);
 }
 return {title,remarks,sessions};
}
function readJSONObject(text){
 if(typeof text!=='string')return null;
 const start=text.indexOf('{'),end=text.lastIndexOf('}');
 if(start<0||end<=start)return null;
 try{return JSON.parse(text.slice(start,end+1))}catch{return null}
}
function readCards(text){
 const json=readJSONObject(text);
 if(Array.isArray(json?.cards))return json.cards;
 const cards=[];
 let question='',answer='',term='',example='',choices=[],readingAnswer=false;
 const finish=()=>{
  if(question&&answer)cards.push({question,answer,term,example,choices,
   format:choices.length?'multiple-choice':window.StudyCardFormats.hasBlank(question)?'fill-in-the-blank':'recall'});
  question=answer=term=example='';choices=[];readingAnswer=false;
 };
 for(const raw of text.split('\n')){
  const line=raw.trim().replace(/^\s*(?:[-*]\s+|\d+[.)]\s+)/,'').replace(/\*\*/g,'');
  const field=/^(question|answer|choices|options|term|example|q|a)\s*:\s*(.*)$/i.exec(line);
  if(field){
   if(/^(question|q)$/i.test(field[1])){finish();question=field[2]}
   else if(/^(choices|options)$/i.test(field[1])){
    choices=field[2].split('|').map(value=>value.trim()).filter(Boolean);
    readingAnswer=false;
   }else if(/^term$/i.test(field[1])){term=field[2];readingAnswer=false}
   else if(/^example$/i.test(field[1])){example=field[2];readingAnswer=false}
   else if(question){answer=field[2];readingAnswer=true}
  }else if(readingAnswer&&line&&!line.startsWith('```')){
   answer+=' '+line;
  }
 }
 finish();
 return cards;
}
function cleanProblems(problems){
 return (Array.isArray(problems)?problems:[]).slice(0,15).map(problem=>({
  prompt:cleanText(problem?.prompt,1000),answer:cleanText(problem?.answer,800),solution:cleanText(problem?.solution,2000)
 })).filter(problem=>problem.prompt&&problem.answer);
}
function readProblems(text){
 const json=readJSONObject(text);
 if(Array.isArray(json?.problems))return cleanProblems(json.problems);
 const problems=[];
 let current={},field='';
 const fields={problem:'prompt',answer:'answer',solution:'solution'};
 for(const raw of text.split('\n')){
  const line=raw.trim().replace(/^\s*(?:[-*]\s+|\d+[.)]\s+)/,'').replace(/\*\*/g,'');
  const match=/^(problem|answer|solution)\s*:\s*(.*)$/i.exec(line);
  if(match){
   field=fields[match[1].toLowerCase()];
   if(field==='prompt'){problems.push(current);current={}}
   current[field]=match[2];
  }else if(field&&line&&!line.startsWith('```')){
   current[field]+=' '+line;
  }
 }
 problems.push(current);
 return cleanProblems(problems);
}
function readSessions(text){
 const json=readJSONObject(text);
 if(Array.isArray(json?.sessions))return json.sessions;
 return text.split('\n').map(line=>{
  const parts=line.trim().replace(/^\|/,'').replace(/\|$/,'').split('|').map(part=>part.trim());
  const [date,start,end,title,details='']=parts;
  return {date,start,end,title,details};
 });
}
function scheduleFallback(request){
 if(!request.windows?.length||!window.StudyScheduleCore)return null;
 const examTasks=(request.events||[]).filter(event=>event.type==='Exam').map((event,index)=>({
  id:'exam-'+index,title:'Review for '+event.title,due:event.date,dueTime:event.start,estimateMinutes:30
 }));
 const tasks=request.tasks.map((task,index)=>({...task,id:'task-'+index}));
 const draft=window.StudyScheduleCore.buildPlan([...tasks,...examTasks],request.windows);
 const remarks=['Study blocks were calculated from My Schedule, calendar events, and task estimates.',
  request.availability||request.instructions?'Review any extra preferences you entered before saving.':'',
  draft.remaining.length?'Some work did not fit before its deadline.':''].filter(Boolean).join(' ');
 return {title:'Study schedule',remarks,sessions:draft.sessions};
}
const cpuOutputs={
 cards:{heading:'Flashcards',budget:210,rule:'For vocabulary, write Question: What does the word mean?, Answer: its definition, Term: the word, Example: one sentence that uses that word. Use source examples when given. Give 2–4 short cards. For other facts omit Term and Example. You may use ____ for a blank or add Choices: wrong option | wrong option.'},
 guide:{heading:'Study guide',budget:400,rule:'Start with ## Concept explanations. Use a ### heading and one or two complete sentences per main idea. Include a brief worked example. Then add ## Vocabulary with up to six important terms, one short actual term | definition row each. Omit table headers and placeholders.'},
 notes:{heading:'Notes',budget:320,rule:'Write formal technical notes, not an overview. Use ## Technical details and ### subheadings. Define terms precisely, explain mechanisms or methods step by step, and include important conditions, units, and distinctions supported by the source.'},
 problems:{heading:'Practice problems',budget:120,rule:'Write one short exercise using Problem:, Answer:, and Solution: lines.'}
};
const materialButtonLabels={notes:'Generate notes',cards:'Generate flashcards',problems:'Generate practice problems',guide:'Generate study guide'};
materials.onchange=event=>{
 if(event.target.name==='output'){
  materials.querySelector('button[type=submit]').textContent=materialButtonLabels[event.target.value]||'Generate';
 }
};
function cpuDraft(text,outputs){
 if(/^\s*(?:I (?:could not|cannot|can't|was unable to)|Unable to)\b/i.test(text))return null;
 const json=readJSONObject(text);
 if(json&&(Array.isArray(json.cards)||Array.isArray(json.problems)||json.notes||json.guide))return json;
 const sections={cards:[],guide:[],notes:[],problems:[]};
 const headings={'flashcards':'cards','study guide':'guide','notes':'notes','practice problems':'problems'};
 let current=outputs.length===1?outputs[0]:'';
 for(const line of text.split('\n')){
  const label=line.trim().replace(/^#{1,6}\s*/,'').replace(/^\d+[.)]\s*/,'')
   .replace(/\*\*/g,'').replace(/(?::|\s*\(\d+\))+$/,'').toLowerCase();
  if(Object.hasOwn(headings,label)){current=headings[label];continue}
  if(/^\s*(?:\d+[.)]\s*)?(?:\*\*)?(?:question|q):/i.test(line))current='cards';
  if(/^\s*(?:\d+[.)]\s*)?(?:\*\*)?problem:/i.test(line))current='problems';
  if(current&&!line.trim().startsWith('```'))sections[current].push(line);
 }
 return {title:'Study materials',cards:readCards(sections.cards.join('\n')),
  guide:sections.guide.join('\n').trim(),notes:sections.notes.join('\n').trim(),
  problems:readProblems(sections.problems.join('\n'))};
}
const guidePractice={heading:'Memory tips, practice problems, and answer key',budget:280,
 rule:'Under ## Memory tips give a specific memory cue. Under ## Practice problems give two short numbered questions, starting with 1. Under ## Answer key give one short matching numbered answer per question. Use complete sentences and finish the entire answer key.'};
const guideSections=['concept explanations','vocabulary','memory tips','practice problems','answer key'];
const guideIncomplete='No usable study guide could be generated. Add study material with a few complete sentences.';
const guideLabels=['Concept explanations','Vocabulary','Memory tips','Practice problems','Answer key'];
const guideAliases={
 'concept review':'concept explanations','key concepts':'concept explanations',review:'concept explanations',
 'key terms':'vocabulary',glossary:'vocabulary','study tips':'memory tips','memorization hacks':'memory tips',
 'practice questions':'practice problems',practice:'practice problems',questions:'practice problems',exercises:'practice problems',answers:'answer key',solutions:'answer key','answer explanations':'answer key'
};
function guideParts(guide,fallback){
 const sections=new Map();
 let current=fallback;
 for(const line of (typeof guide==='string'?guide:'').split(/\r?\n/)){
  if(/^\s*(?:```.*|END OF SECTION[.!]?)\s*$/i.test(line))continue;
  const label=line.trim().replace(/^#{1,6}\s+/,'').replace(/\*\*/g,'').replace(/:$/,'').replace(/^part\s+\d+\s*[:–—-]\s*/i,'').toLowerCase();
  const heading=guideAliases[label]||label;
  if(guideSections.includes(heading)){current=heading;continue}
  if(current){
   if(!sections.has(current))sections.set(current,[]);
   sections.get(current).push(line);
  }
 }
 return sections;
}
function recoverGuide(guide,{fallback,cutoff=false}={}){
 const sections=guideParts(guide,fallback);
 const lastSection=[...sections.keys()].at(-1);
 const body=key=>(sections.get(key)||[]).join('\n').trim();
 function prose(key){
  const value=body(key).replace(/(?:^|\n)\s*#{1,6}[^\n]*$/,'').trim();
  if(!cutoff||key!==lastSection)return value;
  const complete=[...value.matchAll(/[.!?。！？](?=["”’')\]]*(?:\s|$))/g)].at(-1);
  return complete?value.slice(0,complete.index+1):'';
 }
 const vocabularyLines=body('vocabulary').split('\n');
 if(cutoff&&lastSection==='vocabulary')vocabularyLines.pop();
 const vocabulary=vocabularyLines.filter(line=>{
  const fields=line.replace(/^\s*\|\s*|\s*\|\s*$/g,'').split('|').map(field=>field.trim());
  if(fields.length===1)return /^(?:[-*•]\s+)?[^:]+:\s+\S/.test(line)&&!/^\s*(?:[-*•]\s+)?(?:definition|term|word)\s*:/i.test(line);
  return !!fields[0]&&!!fields[1]&&!/^(?:term|word|definition|[-:\s]+)$/i.test(fields[0].replace(/[*_]/g,''));
 }).join('\n');
 function items(key){
  const value=prose(key);
  const matches=[...value.matchAll(/^[ \t]*(?:[-*]\s+)?(?:\*\*)?(?:(?:Q(?:uestion)?|A(?:nswer)?)\s*)?(\d+)[.):][ \t]*(?:\*\*)?[ \t]+/gim)];
  return new Map(matches.map((match,index)=>[Number(match[1]),
   value.slice(match.index+match[0].length,matches[index+1]?.index).trim()]).filter(([,content])=>content));
 }
 const questions=items('practice problems'),answers=items('answer key');
 const matched=[...questions].filter(([number])=>answers.has(number));
 const format=entries=>entries.map(([number,value])=>number+'. '+value).join('\n\n');
 const values=[prose('concept explanations'),vocabulary,prose('memory tips'),
  questions.size?format([...questions]):prose('practice problems'),
  questions.size&&answers.size?format(matched.map(([number])=>[number,answers.get(number)])):prose('answer key')];
 return {
  guide:values.map((value,index)=>value?'## '+guideLabels[index]+'\n'+value:'').filter(Boolean).join('\n\n'),
  partial:cutoff||values.some(value=>!value)||matched.length!==questions.size
 };
}
const guideSteps=[
 {stage:cpuOutputs.guide,fallback:'concept explanations'},
 {stage:guidePractice}
];
function completedGuideText(partial){
 if(typeof partial!=='string')return '';
 // A new heading closes the preceding slide. Keep the open text out of the preview.
 const boundaries=[...partial.matchAll(/^#{2,6}\s+[^\n]+\n/gm)];
 const last=boundaries.at(-1);
 return last?.index>0?partial.slice(0,last.index):'';
}
async function generateCPUGuide(loaded,request,signal,notify){
 const input=[request.text,...request.files.map(file=>file.name+'\n'+file.text),
  request.instructions?'Student preferences: '+request.instructions:''].filter(Boolean).join('\n\n');
 const drafts=[];
 let timedOut=false,recoveredCutoff=false;
 for(const [index,{stage,fallback}] of guideSteps.entries()){
  const {heading,budget,rule}=stage;
  const label=index===0?'concept explanations and vocabulary':heading.toLowerCase();
  const describe=step=>notify({label,index:index+1,total:guideSteps.length,budget,...step});
  describe({phase:'Reading your material'});
  let value='',cutoff=false;
  try{
   value=await loaded.generate([
    {role:'system',content:'Use only the study material. '+rule+' Keep the section concise and finish each thought.'},
    {role:'user',content:input}
   ],{maxTokens:budget,signal,onProgress:message=>{
    if(Number.isInteger(message.tokens))cutoff=message.tokens>=budget;
    const completed=completedGuideText(message.partial);
    const guidePreview=completed?drafts.concat(recoverGuide(completed).guide).join('\n\n'):undefined;
    describe(Number.isInteger(message.tokens)?{phase:'Writing draft',tokens:message.tokens,guidePreview}:{phase:'Reading your material'});
   }});
  }catch(error){
   if(signal?.aborted||error.name!=='TimeoutError')throw error;
   value=error.partial||'';cutoff=true;timedOut=true;
  }
  describe({phase:'Checking the draft'});
  recoveredCutoff||=cutoff;
  if(typeof value==='string'&&!/^\s*(?:I (?:could not|cannot|can't|was unable to)|Unable to)\b/i.test(value)){
   const hasHeading=guideParts(value).size>0;
   const draft=recoverGuide(value,{fallback:hasHeading?undefined:fallback,cutoff});
   if(draft.guide)drafts.push(draft.guide);
  }
  if(drafts.length)describe({phase:'Checking the draft',guidePreview:drafts.join('\n\n')});
  if(timedOut)break;
 }
 return {title:'Study guide',guide:drafts.join('\n\n'),remarks:timedOut?'The browser model timed out.':recoveredCutoff?'A section reached the browser model’s output limit.':''};
}
const noteClarifications={heading:'Clarifications and exceptions',budget:300,
 rule:'Use ## Clarifications and exceptions. Focus on small details that could be misunderstood. Distinguish easily confused terms and explain conditions, edge cases, or a short example where backed by the source. Do not repeat the broad overview or add unsupported details.'};
function documentText(text,output){
 const json=readJSONObject(text);
 return cleanText(json?.[output]||text.replace(/^\s*```[^\n]*\n|\n\s*```\s*$/g,''),11000);
}
async function generateCPUMaterials(loaded,request,signal,notify){
 const selected=request.outputs[0];
 if(selected==='guide')return generateCPUGuide(loaded,request,signal,notify);
 const isNotes=selected==='notes';
 const stages=isNotes?[cpuOutputs.notes,noteClarifications]:[cpuOutputs[selected]];
 const input=['Study material:',request.text,...request.files.map(file=>file.name+'\n'+file.text),
  request.instructions?'Student preferences: '+request.instructions:''].filter(Boolean).join('\n\n');
 const drafts=[];
 let stalled=false;
 for(const [index,{heading,budget,rule}] of stages.entries()){
  const label=isNotes&&index===0?'technical details':heading.toLowerCase();
  const describe=step=>notify({label,index:index+1,total:stages.length,budget,...step});
  describe({phase:'Reading your material'});
  let text;
  try{
   text=await loaded.generate([
    {role:'system',content:'Base explanations on the supplied material. Output only '+label+'. Skip the introduction. '+rule},
    {role:'user',content:input}
   ],{maxTokens:budget,signal,onProgress:message=>describe(Number.isInteger(message.tokens)
    ?{phase:'Writing draft',tokens:message.tokens}:{phase:'Reading your material'})});
  }catch(error){
   if(signal?.aborted||error.name!=='TimeoutError')throw error;
   text=error.partial||'';stalled=true;
  }
  describe({phase:'Checking the draft'});
  if(typeof text==='string'&&!/^\s*(?:I (?:could not|cannot|can't|was unable to)|Unable to)\b/i.test(text))drafts.push(text);
  if(stalled)break;
 }
 const draft=isNotes?{title:cpuOutputs[selected].heading,[selected]:drafts.map(text=>documentText(text,selected)).filter(Boolean).join('\n\n')}:cpuDraft(drafts.join('\n'),[selected]);
 const data=localResult(draft,request);
 if(isNotes&&(stalled||drafts.length!==stages.length))data.remarks='The CPU model returned an incomplete draft. Review the sections it finished.';
 else if(stalled)data.remarks='The CPU model stalled. Review the material recovered so far.';
 return data;
}
function excerptsFrom(request){
 const text=[request.text,...request.files.map(file=>file.text)].filter(Boolean).join('\n');
 const rows=text.split(/\r?\n/).slice(0,160);
 const lines=[];
 const seen=new Set();
 for(const row of rows){
  for(const chunk of row.split(/(?<=[.!?])\s+/)){
   const line=chunk.replace(/^\s*(?:#{1,6}\s+|[-*•]\s+|\d+[.)]\s+)/,'')
    .replace(/\s+/g,' ').trim();
   if(line.length<8||line.length>300||seen.has(line.toLowerCase())||
      (line.match(/[\p{L}\p{N}]+/gu)||[]).length<3)continue;
   seen.add(line.toLowerCase());
   lines.push(line);
   if(lines.length===8)return lines;
  }
 }
 return lines;
}
function sourceCard(excerpt){
 const definition=/^([^:]{2,45}):\s+(.+)$/.exec(excerpt);
 if(definition){
  return {format:'recall',question:'How do your notes define '+definition[1]+'?',answer:definition[2],choices:[]};
 }
 const common=new Set('a an the and or because that this these those there they when where which what would could should with from into through about also then very some many most have has been being will were are was'.split(' '));
 const tokens=[...excerpt.matchAll(/[\p{L}][\p{L}\p{N}-]*/gu)]
  .filter(match=>match[0].length>2&&!common.has(match[0].toLowerCase()));
 const term=tokens.sort((a,b)=>b[0].length-a[0].length)[0];
 if(!term)return null;
 return {format:'fill-in-the-blank',question:excerpt.slice(0,term.index)+'____'+excerpt.slice(term.index+term[0].length),
  answer:term[0],choices:[]};
}
function completeFromSource(data,request){
 const missing=request.outputs.filter(key=>Array.isArray(data[key])?!data[key].length:!data[key]);
 if(!missing.length)return data;
 const excerpts=excerptsFrom(request);
 if(!excerpts.length)return data;
 const cards=excerpts.map(excerpt=>({excerpt,card:sourceCard(excerpt)})).filter(item=>item.card);
 const bullets=excerpts.slice(0,5).map(excerpt=>'• '+excerpt).join('\n');
 const filled=[];
 for(const key of missing){
  if(key==='cards')data.cards=cards.slice(0,4).map(item=>item.card);
  else if(key==='notes'){
   data.notes='## Source details\n'+excerpts.map(excerpt=>'• '+excerpt).join('\n');
   data.remarks=[data.remarks,'The model did not finish the technical notes. These details were taken directly from the source.'].filter(Boolean).join(' ');
  }
  else if(key==='problems')data.problems=cards.slice(0,2).map(({excerpt,card})=>({
   prompt:card.format==='fill-in-the-blank'?'Complete the statement from your material: '+card.question:card.question,
   answer:card.answer,solution:'Check this line from your source: '+excerpt
  }));
  if(Array.isArray(data[key])?data[key].length:data[key])filled.push(cpuOutputs[key].heading.toLowerCase());
 }
 if(filled.length)data.remarks=[data.remarks,'Built from the source text: '+filled.join(', ')+'.'].filter(Boolean).join(' ');
 return data;
}
async function generateLocal(request,signal,notify){
 const structuredPlan=request.mode==='plan'&&request.windows?.length;
 if(structuredPlan&&!await gpuAdapter())return scheduleFallback(request);
 const input=JSON.stringify(request);
 if(input.length>7500){
  const fallback=request.mode==='plan'&&scheduleFallback(request);
  if(fallback)return fallback;
  throw Error('This request is too long for browser AI. Use a shorter excerpt or fewer deadlines.');
 }
 if(!cached&&!enginePromise)throw Error('Click Download model first.');
 const settings=(await loadConfig()).local[request.mode];
 const loaded=await loadModel();
 signal?.throwIfAborted();
 if(structuredPlan&&loaded.kind==='cpu')return scheduleFallback(request);
 let output;
 try{
  if(loaded.kind==='cpu'&&request.mode==='materials'){
   output=await generateCPUMaterials(loaded,request,signal,notify);
  }else if(loaded.kind==='cpu'){
   const label='study sessions',budget=250;
   const describe=step=>notify({label,index:1,total:1,budget,...step});
   describe({phase:'Reading your availability'});
   const text=await loaded.generate([{role:'system',content:settings.instructions+
    ' Write each session as one line: YYYY-MM-DD | HH:MM | HH:MM | title | details. Use 24-hour time and return at most four lines.'},
    {role:'user',content:input}],{maxTokens:budget,signal,onProgress:message=>describe(
     Number.isInteger(message.tokens)?{phase:'Writing draft',tokens:message.tokens}:{phase:'Reading your availability'})});
   output={title:'Study schedule',sessions:readSessions(text)};
  }else{
   const result=await loaded.engine.chat.completions.create({
    temperature:.2,max_tokens:request.outputs?.includes('notes')?3200:request.outputs?.includes('guide')?2400:1200,
    response_format:{type:'json_object',schema:JSON.stringify(settings.schema)},
    messages:[{role:'system',content:settings.instructions+
     (request.mode==='materials'?' Focus only on '+cpuOutputs[request.outputs[0]].heading.toLowerCase()+'. '+(request.outputs[0]==='guide'?'':cpuOutputs[request.outputs[0]].rule):
      ' Keep the plan to at most 10 sessions.')+' Return JSON matching the response schema.'},
     {role:'user',content:input}]
   });
   const choice=result.choices?.[0];
   output=readJSONObject(choice?.message?.content);
   if(request.outputs?.includes('guide')&&choice?.finish_reason==='length'){
    output={...output,guide:recoverGuide(output?.guide,{cutoff:true}).guide,remarks:'The browser model reached its output limit.'};
   }
  }
 }catch(error){
  const fallback=request.mode==='plan'&&scheduleFallback(request);
  if(fallback)return fallback;
  if(request.mode!=='materials'||request.outputs.includes('guide')||signal?.aborted)throw error;
  output={remarks:'The browser model could not finish its draft.'};
 }
 const data=localResult(output,request);
 if(request.mode==='plan'&&!data.sessions.length){
  const fallback=scheduleFallback(request);
  if(fallback)return fallback;
  if(!output)throw Error('No usable sessions were generated. Add Available blocks in My Schedule and try again.');
 }
 if(request.mode==='materials'){
  completeFromSource(data,request);
  if(!data.cards.length&&!data.guide&&!data.notes&&!data.problems.length){
   if(request.outputs.includes('guide'))return data;
   throw Error('There is too little readable source text to make study materials. Paste a few complete sentences or upload a text file.');
  }
 }
 return data;
}
function localDate(date){
 return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
}
function element(tag,text){
 const node=document.createElement(tag);
 node.textContent=text;
 return node;
}
function action(label,handler){
 const button=element('button',label);
 button.type='button';
 button.onclick=()=>{
  try{handler();button.disabled=true;button.textContent='Saved'}
  catch(error){toast(error.message)}
 };
 return button;
}
function escapePattern(value){return value.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&')}
function termPattern(term){return new RegExp('(?<![\\p{L}\\p{N}])'+escapePattern(term)+'(?![\\p{L}\\p{N}])','iu')}
function vocabularyCards(cards,request){
 const formats=window.StudyCardFormats;
 const source=[request.text,...request.files.map(file=>file.text)].filter(Boolean).join('\n');
 const lines=source.split(/\r?\n/).slice(0,150);
 const terms=new Map();
 function add(term,definition,example='',card=null){
  term=cleanText(term,120);definition=cleanText(definition,600);
  if(!term||!definition||term.toLowerCase()===definition.toLowerCase())return;
  const key=term.toLowerCase(),old=terms.get(key);
  if(!old||!old.example)terms.set(key,{term,definition,example:cleanText(example,300)||old?.example||'',card:card||old?.card});
 }
 for(const card of cards){
  if(card.term&&card.format!=='fill-in-the-blank')add(card.term,card.answer,card.example,card);
  else{
   const match=/^What (?:does (.+?) mean|is (?:an? |the )?(.+?))\??$/i.exec(card.question);
   if(match&&card.example)add(match[1]||match[2],card.answer,card.example,card);
  }
 }
 let latest=null;
 for(const raw of lines){
  const line=raw.replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+)/,'').trim();
  const example=/^(?:example(?: sentence)?|e\.g\.)[: ]\s*(.+)$/i.exec(line);
  if(example&&latest){
   const entry=terms.get(latest);
   if(entry&&termPattern(entry.term).test(example[1]))entry.example=cleanText(example[1],300);
   continue;
  }
  const pair=/^([\p{L}\p{N}][\p{L}\p{N}’'() -]{0,69})(?:\s*[:–—]\s*|\s+-\s+|\t+)([\p{L}\p{N}].+)$/u.exec(line);
  if(!pair||/^(?:notes?|examples?|definition|vocabulary|chapter|unit|topic|part)(?:\s+\d+)?$/i.test(pair[1].trim()))continue;
  const term=pair[1].trim(),tail=pair[2];
  const marked=/^(.*?)\s*[.;]\s*(?:example(?: sentence)?|e\.g\.)[: ]\s*(.+)$/i.exec(tail);
  latest=term.toLowerCase();
  if(!terms.has(latest))add(term,marked?.[1]||tail,marked?.[2]);
  else if(marked?.[2])terms.get(latest).example=cleanText(marked[2],300);
 }
 if(!terms.size)return cards;
 const sourceSentences=lines.flatMap(line=>line.split(/(?<=[.!?])\s+/)).map(line=>line.trim());
 const result=cards.filter(card=>!terms.has(card.term?.toLowerCase())&&
  ![...terms.values()].some(entry=>formats.matches(entry.definition,card.answer)&&
   (card.question===entry.card?.question||termPattern(entry.term).test(card.question))));
 for(const {term,definition,example,card} of [...terms.values()].slice(0,36)){
  const pattern=termPattern(term);
  const context=[example,...sourceSentences].find(sentence=>sentence&&sentence.length<=300&&
   !/^(?:example(?: sentence)?|e\.g\.)[: ]/i.test(sentence)&&
   !/^[^:]{1,70}:/.test(sentence)&&pattern.test(sentence)&&sentence.split(/\s+/).length>=4);
  result.push(formats.tidy({...card,term,question:card?.question||'What does “'+term+'” mean?',answer:definition,
   reversePrompt:definition,reverseAnswer:term}));
  // A source definition can also serve as a complete cloze sentence when there is no separate example.
  const sentence=context||term+' means '+definition.replace(/[.!?]$/,'')+'.';
  const question=sentence.replace(pattern,'____');
  if(question!==sentence)result.push(formats.tidy({term,question,answer:term,example:sentence,format:'fill-in-the-blank',
   reversePrompt:'Recall the example sentence for “'+term+'”.',reverseAnswer:sentence}));
 }
 return result.filter(Boolean);
}
function saveGenerated(data,request,options){
 if(request.outputs.includes('guide')){
  const recovered=recoverGuide(data.guide,{fallback:guideParts(data.guide).size?undefined:'concept explanations'});
  const excerpts=recovered.guide?[]:excerptsFrom(request);
  if(!recovered.guide&&!excerpts.length)throw Error(guideIncomplete);
  data.guide=recovered.guide||'## Concept explanations\n'+excerpts.join('\n\n');
  if(recovered.partial){
   const parts=guideParts(data.guide);
   if(!parts.has('practice problems')&&!parts.has('answer key')){
    const source=excerptsFrom(request);
    if(source.length){
     data.guide+='\n\n## Practice problems\n1. Explain one key idea from the material in your own words. Include a detail that supports your explanation.'
      +'\n\n## Answer key\n1. Compare your explanation with this detail from the source: '+source[0];
    }
   }
   data.remarks=[data.remarks,excerpts.length?'Saved a review from your source text.':'Saved the usable parts of the guide. Some sections or answers may be missing.'].filter(Boolean).join(' ');
  }
 }
 const normalized=(Array.isArray(data.cards)?data.cards:[]).map(window.StudyCardFormats.tidy).filter(Boolean);
 const cards=request.outputs.includes('cards')?vocabularyCards(normalized,request):normalized;
 return window.studyMaterials.saveGenerated({...data,cards,problems:cleanProblems(data.problems)},request.outputs,options);
}
function showPlan(data,request){
 if(!data.sessions.length){results.append(element('p','No study sessions fit the information supplied.'));return}
 const section=element('section',''),list=element('ul',''),choices=[];
 for(const session of data.sessions){
  const item=element('li',''),label=element('label',''),checkbox=document.createElement('input');
  checkbox.type='checkbox';checkbox.checked=true;
  label.append(checkbox,document.createTextNode(`${session.date} · ${session.start}–${session.end} · ${session.title}`));
  item.append(label);
  if(session.details)item.append(element('p',session.details));
  list.append(item);choices.push({checkbox,session});
 }
 section.append(element('h4','Review study sessions'),list);
 if(request.windows?.length&&window.studySchedule){
  section.append(action('Save and keep plan updated',()=>{
   const sessions=choices.filter(row=>row.checkbox.checked).map(row=>row.session);
   if(!sessions.length)throw Error('Select at least one session.');
   window.studySchedule.saveDraft(request.from,request.through,sessions);
   toast('Study plan saved to My Schedule and Calendar.');
  }));
 }else section.append(action('Add selected sessions to planner',()=>{
  const selected=choices.filter(row=>row.checkbox.checked);
  if(!selected.length)throw Error('Select at least one session.');
  if(state.tasks.length+selected.length>2000)throw Error('Remove old planner tasks before adding these sessions.');
  for(const {session} of selected){
   state.tasks.push({id:crypto.randomUUID(),title:session.title,subject:'Study session',
    description:`Study from ${session.start} to ${session.end}. ${session.details}`,
    due:session.date,dueTime:session.start,dueZone:zone,assignee:'Me',done:false,listId:'default',studySession:true});
  }
  save();window.renderPlanner?.();toast('Study sessions added to your personal planner.');
 }));
 results.append(section);
}
function encodeFile(file){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve({name:file.name,base64:String(reader.result).split(',')[1]});
  reader.onerror=()=>reject(Error('Could not read '+file.name+'.'));
  reader.readAsDataURL(file);
 });
}
async function run(event,mode){
 event.preventDefault();
 if(panel.dataset.busy)return;
 const form=event.currentTarget,status=form.querySelector('[role=status]'),button=form.querySelector('button[type=submit]');
 const cancel=form.querySelector('[data-ai-cancel]'),controller=new AbortController();
 const tracker=form.querySelector('[data-draft-progress]');
 const phase=tracker.querySelector('[data-draft-phase]'),bar=tracker.querySelector('[data-draft-bar]');
 const detail=tracker.querySelector('[data-draft-detail]'),elapsed=tracker.querySelector('[data-draft-elapsed]');
 const started=Date.now();
 let clockTimer,preview,lastPreview='';
 function updateElapsed(){
  const seconds=Math.floor((Date.now()-started)/1000);
  elapsed.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' elapsed';
 }
 function updateProgress(step){
  if(step.guidePreview?.trim()&&step.guidePreview!==lastPreview){
   lastPreview=step.guidePreview;
   if(preview)preview.update(lastPreview,true);
   else{
    preview=window.studyMaterials?.previewGuide(lastPreview);
    if(preview){
     results.replaceChildren(element('h3','Study guide preview'),preview.element);
     results.hidden=false;
    }
   }
  }
  tracker.hidden=false;cancel.hidden=false;
  if(clockTimer===undefined){updateElapsed();clockTimer=setInterval(updateElapsed,1000)}
  const label=step.phase+' · '+step.label+' ('+step.index+' of '+step.total+')';
  if(phase.textContent!==label){phase.textContent=label;status.textContent=label}
  if(Number.isInteger(step.tokens)){
   bar.max=step.budget;bar.value=Math.min(step.tokens,step.budget);
   detail.textContent=step.tokens+' of '+step.budget+' output tokens used';
  }else{
   bar.removeAttribute('value');
   detail.textContent=step.phase==='Checking the draft'?'Formatting the result for review.':'This step can take longer on a CPU.';
  }
 }
 cancel.onclick=()=>controller.abort(new DOMException('Generation canceled.','AbortError'));
 const useLocal=local();
 panel.dataset.busy='true';button.disabled=true;provider.disabled=true;
 status.textContent='Preparing your request…';
 try{
  if(!navigator.onLine)throw Error('AI Study Studio needs an internet connection.');
  const fields=new FormData(form);
  const request={mode,instructions:String(fields.get('instructions')||'')};
  if(mode==='materials'){
   const files=[...form.elements.files.files],output=String(fields.get('output')||'');
   if(!Object.hasOwn(cpuOutputs,output))throw Error('Choose one output.');
   const outputs=[output];
   const links=String(fields.get('links')||'').split(/\n/).map(link=>link.trim()).filter(Boolean);
   const text=String(fields.get('text')).trim();
   if(!text&&!links.length&&!files.length)throw Error('Paste study material, upload a file, or add a link.');
   if(links.length>5)throw Error('Use up to five links.');
   if(files.length>3||files.some(file=>file.size===0||file.size>2_000_000||!(/\.(pdf|docx|pptx|xlsx|txt|md|csv)$/i.test(file.name))))throw Error('Choose up to three supported files of 2 MB each.');
   if(textOnly()&&(links.length||files.some(file=>!(/\.(txt|md|csv)$/i.test(file.name)))))throw Error('This provider supports pasted text and TXT, Markdown, or CSV files only.');
   if(textOnly()&&files.reduce((total,file)=>total+file.size,0)>75000)throw Error('Choose up to 75 KB of text files per request.');
   Object.assign(request,{outputs,links,text,files:await Promise.all(files.map(file=>useLocal
    ?file.text().then(text=>({name:file.name,text})):encodeFile(file)))});

  }else{
   const now=new Date(),today=localDate(now),from=String(fields.get('from')),through=String(fields.get('through'));
   if(from<today||through<from||(Date.parse(through)-Date.parse(from))>30*86400000)throw Error('Choose a date range of up to 31 days starting today or later.');
   const source=window.studySchedule?.tasks()||state.tasks;
   const tasks=fields.has('includeTasks')?source
    .filter(task=>!task.done&&!task.studySession)
    .sort((a,b)=>(a.due||'9999-99-99').localeCompare(b.due||'9999-99-99')).slice(0,useLocal?28:80)
    .map(task=>({title:task.title.slice(0,200),due:/^\d{4}-\d{2}-\d{2}$/.test(task.due)?task.due:'',
     time:/^\d{2}:\d{2}$/.test(task.dueTime)?task.dueTime:'',zone:task.dueZone||zone,
     estimateMinutes:Number.isSafeInteger(task.estimateMinutes)?task.estimateMinutes:0})):[];
   const localTime=from===today?String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0'):'00:00';
   const availability=String(fields.get('availability')).trim();
   const windows=window.studySchedule?.hasAvailability()?window.studySchedule.windows(from,through):undefined;
   const events=(window.studySchedule?.events(from,through)||[]).map(({title,type,date,start,end,details})=>({title,type,date,start,end,details}));
   if(!availability&&!windows)throw Error('Mark available time in My Schedule or describe it here.');
   if(windows&&!windows.length)throw Error('No available blocks fit these dates after calendar events. Adjust the dates or My Schedule.');
   const weekly=window.studySchedule?.weekly()||[];
   Object.assign(request,{availability,from,through,zone,localTime,tasks,windows,events,weekly});
  }
  status.textContent='Generating your draft…';
  let data;
  if(useLocal){
   data=await generateLocal(request,controller.signal,updateProgress);
   controller.signal.throwIfAborted();
  }
  else{
   const response=await fetch('/api/study-ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)});
   data=await response.json();
   if(!response.ok)throw Error(data.error||'Could not generate a draft.');
  }
  if(mode==='materials'){
   const saved=saveGenerated(data,request,{open:!preview});
   if(preview){
    preview.update(data.guide,false);
    const open=element('button','Open saved guide');
    open.type='button';open.onclick=()=>window.studyMaterials.showGuide(saved[0].id);
    results.append(open);
   }
   status.textContent='Saved in '+({cards:'Flashcards',problems:'Flashcards',guide:'Topic guides',notes:'My notebooks'})[request.outputs[0]]+'.';
   if(data.remarks)toast(data.remarks);
  }else{
   results.replaceChildren(element('h3',data.title));
   if(data.remarks)results.append(element('p',data.remarks));
   showPlan(data,request);
   results.hidden=false;
   status.textContent='Draft ready to review.';
   results.scrollIntoView({block:'nearest'});
  }
 }catch(error){
  status.textContent=error.message||'Could not generate a draft.';
  if(preview){
   preview.update(lastPreview,false);
   results.append(element('p','This preview was not saved.'));
  }
 }
 finally{
  if(clockTimer!==undefined)clearInterval(clockTimer);
  tracker.hidden=true;cancel.hidden=true;button.disabled=false;provider.disabled=false;delete panel.dataset.busy;
 }
}
const now=new Date(),end=new Date(now.getFullYear(),now.getMonth(),now.getDate()+6);
plan.elements.from.value=plan.elements.from.min=localDate(now);
plan.elements.through.value=localDate(end);
plan.elements.through.min=localDate(now);
materials.onsubmit=event=>run(event,'materials');
plan.onsubmit=event=>run(event,'plan');
})();

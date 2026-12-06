const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const ts=require('typescript');
const zod=require('zod/v4');

const source=ts.transpileModule(fs.readFileSync('app/api/study-ai/route.ts','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText;
function setup(result,{key='test-key',signedIn=true,ollama={}}={}){
 const exports={};
 const calls=[];
 vm.runInNewContext(source,{exports,URL,TextDecoder,AbortSignal,Buffer,require(name){
  if(name==='zod/v4')return zod;
  if(name==='cloudflare:workers')return{env:{OPENAI_API_KEY:key,...ollama}};
  if(name==='../../study-auth')return {
   getStudyUser:async()=>signedIn?{userId:'student'}:null,
   sameOrigin:request=>request.headers.get('origin')===new URL(request.url).origin,
   limitAuth:async()=>true,json:(body,status)=>Response.json(body,{status})
  };
  throw Error('Unexpected import '+name);
 },async fetch(url,options){
  calls.push({url,body:JSON.parse(options.body)});
  if(url.endsWith('/api/chat'))return Response.json({done:true,done_reason:'stop',message:{content:JSON.stringify(result)}});
  return Response.json({status:'completed',output:[{type:'message',content:[{
   type:'output_text',text:JSON.stringify(result),annotations:[
    {type:'url_citation',url:'https://example.com/lesson',title:'Lesson'}
   ]
  }]}]});
 }});
 return {calls,send(payload){
  return exports.POST(new Request('https://study.example/api/study-ai',{
   method:'POST',headers:{'content-type':'application/json',origin:'https://study.example'},
   body:JSON.stringify(payload)
  }));
 }};
}
const material={
 mode:'materials',instructions:'Focus on vocabulary',text:'Class material',links:['https://example.com/lesson'],
 files:[{name:'notes.pdf',base64:'YQ=='}],outputs:['cards','notes']
};

test('study materials keep requested outputs and send files and public links using Responses',async()=>{
 const h=setup({title:'Biology',cards:[{question:'What is DNA?',answer:'A molecule that stores genetic information.',format:'recall',choices:[],term:'DNA',example:'The DNA in that sample was sequenced.'}],guide:'Unrequested',notes:'Vocabulary',remarks:'',problems:[{prompt:'Explain where DNA is stored.',answer:'In the nucleus.',solution:'Recall where eukaryotic chromosomes are found.'}]});
 const response=await h.send({...material,outputs:[...material.outputs,'problems']});
 assert.equal(response.status,200);
 const result=await response.json(),body=h.calls[0].body;
 assert.equal(body.input[0].content[1].file_data,'data:application/pdf;base64,YQ==');
 assert.deepEqual(body.tools[0].filters.allowed_domains,['example.com']);
 assert.equal(body.store,false);
 assert.equal(result.guide,'');
 assert.equal(result.cards.length,1);
 assert.equal(result.problems[0].answer,'In the nucleus.');
 assert.equal(result.sources[0].title,'Lesson');
});

test('unconfigured or signed-out users cannot send material to the model',async()=>{
 const noKey=setup(null,{key:''}),signedOut=setup(null,{signedIn:false});
 assert.equal((await noKey.send(material)).status,503);
 assert.equal((await signedOut.send(material)).status,401);
 assert.equal(noKey.calls.length+signedOut.calls.length,0);
});

test('the schedule draft drops past, out-of-range and overlapping sessions',async()=>{
 const slot=(date,start,end)=>({title:'Review',date,start,end,details:'Recall practice'});
 const h=setup({title:'Review plan',remarks:'',sessions:[
  slot('2026-12-05','10:00','11:00'),
  slot('2026-12-05','12:00','13:00'),
  slot('2026-12-05','12:30','13:30'),
  slot('2026-12-10','12:30','13:30')
 ]});
 const response=await h.send({mode:'plan',instructions:'',availability:'Saturday noon to 2 pm',
  from:'2026-12-05',through:'2026-12-06',localTime:'11:00',zone:'America/Los_Angeles',tasks:[]});
 assert.equal(response.status,200);
 assert.deepEqual((await response.json()).sessions,[slot('2026-12-05','12:00','13:00')]);
});

test('configured Ollama uses structured chat and extracts text uploads locally',async()=>{
 const h=setup({title:'Study notes',cards:[],guide:'',notes:'Vocabulary',remarks:'',problems:[]},{
  key:'',ollama:{OLLAMA_BASE_URL:'https://gateway.example',OLLAMA_MODEL:'local-model',OLLAMA_API_KEY:'token'}
 });
 const request={...material,links:[],files:[{name:'notes.txt',base64:'Vm9jYWJ1bGFyeQ=='}],outputs:['notes']};
 const response=await h.send(request);
 assert.equal(response.status,200);
 assert.equal((await response.json()).notes,'Vocabulary');
 assert.equal(h.calls[0].url,'https://gateway.example/api/chat');
 assert.equal(h.calls[0].body.model,'local-model');
 assert.equal(h.calls[0].body.stream,false);
 assert.equal(h.calls[0].body.format.type,'object');
 assert.match(h.calls[0].body.messages[1].content,/"text":"Vocabulary"/);
 assert.equal((await h.send({...request,links:material.links})).status,400);
 assert.equal(h.calls.length,1);
});

for(const backend of ['gpu','cpu'])test('browser AI sets up the '+backend+' model and sends study material only to the worker',async()=>{
 const elements=new Map(),calls=[],workerCalls=[];
 let hang=false,malformed=false,jobStarted,expire,terminated=false,progressMessage,activeTab='',saved=0,output='cards',sourceText='Class material about cells. Living things are made of cells.';
 const node=()=>({textContent:'',hidden:false,children:[],prepend(...items){this.children.unshift(...items)},append(...items){this.children.push(...items)},
  replaceChildren(...items){this.children=items},scrollIntoView(){},removeAttribute(){},setAttribute(){},focus(){},select(){},setCustomValidity(){}});
 const panel={dataset:{},querySelectorAll(){return []},querySelector(selector){
  if(!elements.has(selector))elements.set(selector,node());
  return elements.get(selector);
 }};
 const shelf=node(),state={cards:[]};
 shelf.querySelector=()=>null;
 const provider=panel.querySelector('#ai-provider');
 provider.value='local';
 provider.options=[{},{}];
 const materials=panel.querySelector('#ai-materials');
 materials.elements={files:{files:[]},links:{}};
 const status=node(),bar=node(),phase=node(),detail=node(),elapsed=node();
 const tracker=node();
 tracker.querySelector=selector=>({'[data-draft-phase]':phase,'[data-draft-bar]':bar,
  '[data-draft-detail]':detail,'[data-draft-elapsed]':elapsed})[selector];
 const controls={'[role=status]':status,'[data-draft-progress]':tracker,
  'button[type=submit]':node(),'[data-ai-cancel]':node()};
 materials.querySelector=selector=>controls[selector];
 const plan=panel.querySelector('#ai-plan');
 plan.elements={from:{},through:{}};
 plan.querySelector=selector=>controls[selector];
 const browser={studyOfflinePage:false};
 vm.runInNewContext(fs.readFileSync('public/study-assets/flashcard-formats.js','utf8'),{window:browser});
 vm.runInNewContext(fs.readFileSync('public/study-assets/schedule-core.js','utf8'),{window:browser,Date,Intl});
 const date=browser.StudyScheduleCore.dateAfter(browser.StudyScheduleCore.localDate(new Date()),1);
 browser.studySchedule={
  hasAvailability:()=>true,windows:()=>[{date,start:'09:00',end:'10:00'}],
  tasks:()=>[{id:'biology',title:'Cell review',due:date,estimateMinutes:30}],
  events:()=>[],weekly:()=>[]
 };
 const browserSource=fs.readFileSync('public/study-assets/study-ai.js','utf8')
  .replace('import(engineURL)','loadTestLibrary()');
 const library={
  hasModelInCache:async()=>false,
  async CreateWebWorkerMLCEngine(){
   calls.push('download');
   return {chat:{completions:{async create(request){
    workerCalls.push(request);
    return {choices:[{finish_reason:'stop',message:{content:JSON.stringify({
     title:'Biology',cards:[{question:'What is a cell?',answer:'A basic unit of life.',format:'multiple-choice',choices:['A planet','A rock'],term:'',example:''}],
     guide:'',notes:'',remarks:'',problems:[{prompt:'Apply this fact about cells.',answer:'The cell is a basic unit of life.',solution:'Use the definition from the source.'}]
    })}}]};
   }}}};
  }
 };
 vm.runInNewContext(browserSource,{
  document:{getElementById:id=>id==='study-ai'?panel:shelf,addEventListener(){},createElement:node,createTextNode:text=>({textContent:text})},
  state,crypto:webcrypto,TextEncoder,save(){saved++},renderCard(){},go(tab){activeTab=tab},
  window:browser,navigator:{onLine:true,gpu:{requestAdapter:async()=>backend==='gpu'?{}:null}},
  AbortController,DOMException,setInterval(){return 1},clearInterval(){},setTimeout(fn){expire=fn;return 1},clearTimeout(){expire=null},
  Worker:class{
   constructor(url){assert(url.includes(backend==='cpu'?'cpu-worker.js':'study-ai-worker.js'))}
   addEventListener(){}
   terminate(){terminated=true}
   postMessage({id,type,messages}){
    if(type==='load'){calls.push('download');this.onmessage({data:{id,value:true}})}
    else{
     workerCalls.push({messages});
     if(hang){
      progressMessage=(data)=>this.onmessage({data:{id,...data}});
      jobStarted?.();return;
     }
     const value=malformed?'I could not prepare your draft.':'## Flashcards\n1. **Question:** A cell is a ____ of life.\n**Answer:** basic unit\n2. Question: Which can reproduce?\nAnswer: Living organisms\nChoices: Rocks | Clouds'+
      '\n## Practice problems\nProblem: Apply this fact about cells.\nAnswer: The cell is a basic unit of life.\nSolution: Use the definition from the source.';
     this.onmessage({data:{id,value}});
    }
   }
  },loadTestLibrary:async()=>library,
  FormData:class{
   get(key){return key==='output'?output:key==='text'?sourceText:key==='from'||key==='through'?date:''}
   has(key){return key==='includeTasks'}
  },
  fetch:async(url,options)=>{
   calls.push(options.method||'GET');
   assert.equal(url,'/api/study-ai');
   assert.equal(options.body,undefined);
   return {ok:true,json:async()=>({provider:'unconfigured',local:{materials:{
    schema:{type:'object'},instructions:'Use the supplied source.'
   },plan:{schema:{type:'object'},instructions:'Build a plan.'}}})};
  }
 });
 const event={preventDefault(){},currentTarget:materials};
 await materials.onsubmit(event);
 assert.match(status.textContent,/Download model first/);
 assert.equal(workerCalls.length,0);
 await panel.querySelector('#ai-download').onclick();
 await materials.onsubmit(event);
 assert.deepEqual(calls,['download','GET']);
 assert.match(workerCalls[0].messages[1].content,/Class material about cells/);
 assert.equal(activeTab,'generated-study');
 assert.equal(status.textContent,'Saved in Study.');
 assert.equal(saved,1);
 const renameForm=shelf.children.find(item=>item.id==='rename-study-set');
 const titleInput=renameForm.children[0].children[0];
 titleInput.value='  Cells and membranes  ';
 renameForm.onsubmit({preventDefault(){}});
 assert.equal(state.generatedStudy[0].title,'Cells and membranes');
 assert(state.cards.every(card=>card.sourceTitle==='Cells and membranes'));
 assert.equal(saved,2);
 assert.equal(state.generatedStudy[0].problems.length,0);
 assert(state.cards.some(card=>card.format==='multiple-choice'));
 if(backend==='cpu')assert(state.cards.some(card=>card.format==='fill-in-the-blank'));
 assert.match(workerCalls[0].messages[0].content,/flashcards/);
 output='problems';
 await materials.onsubmit(event);
 assert.equal(state.generatedStudy.at(-1).problems.length,1);
 assert.match(JSON.stringify(shelf),/Show answer and solution/);
 assert.match(workerCalls[1].messages[0].content,/practice problems/);
 if(backend==='cpu'){
  await plan.onsubmit({preventDefault(){},currentTarget:plan});
  assert.equal(workerCalls.length,2,'each selected output uses one call and saved-availability schedules skip generation');
  assert.equal(status.textContent,'Draft ready to review.');
  const results=panel.querySelector('#ai-results');
  assert.match(results.children[1].textContent,/calculated from My Schedule/);
  assert.match(JSON.stringify(results),/09:00–09:30 · Cell review/);
  hang=true;output='cards';
  const started=new Promise(resolve=>{jobStarted=resolve});
  const running=materials.onsubmit(event);
  await started;
  assert.match(status.textContent,/Reading your material · flashcards/);
  const initialTimeout=expire;
  progressMessage({tokens:48,partial:'Question: What is a cell?\nAnswer: The basic unit of life.'});
  assert.match(phase.textContent,/Writing draft · flashcards/);
  assert.match(detail.textContent,/48 of 210 output tokens/);
  assert.equal(bar.value,48);
  assert.notEqual(expire,initialTimeout);
  expire();
  await running;
  assert.match(JSON.stringify(shelf),/material recovered so far/);
  assert.match(state.cards.at(-1).answer,/basic unit of life/);
  assert.equal(terminated,true);
  hang=false;malformed=true;
  for(output of ['cards','guide','notes','problems'])await materials.onsubmit(event);
  const [recoveredCards,recoveredGuide,recoveredNotes,recoveredProblems]=state.generatedStudy.slice(-4);
  assert.equal(status.textContent,'Saved in Study.');
  assert.match(recoveredNotes.remarks,/Built from the source text/);
  assert.match(recoveredNotes.notes,/Living things are made of cells/);
  assert.match(recoveredGuide.guide,/Quick review/);
  assert(recoveredProblems.problems.length>0);
  assert(state.cards.some(card=>card.sourceDeck===recoveredCards.id&&card.format==='fill-in-the-blank'));
  sourceText='Osmosis: movement of water across a membrane.\nExample: Osmosis moves water into a plant cell.\nDiffusion — movement from high to low concentration.\nExample: Diffusion spreads perfume through the room.\nHomeostasis: regulation of internal conditions.\nExample: Sweating helps the body maintain homeostasis.';
  output='cards';await materials.onsubmit(event);
  const vocabulary=state.cards.filter(card=>card.sourceDeck===state.generatedStudy.at(-1).id&&card.term);
  assert.equal(vocabulary.length,6);
  const osmosis=vocabulary.find(card=>card.term==='Osmosis'&&card.format==='fill-in-the-blank');
  assert.equal(osmosis.question,'____ moves water into a plant cell.');
  assert.equal(osmosis.reverseAnswer,'Osmosis moves water into a plant cell.');
  assert.equal(vocabulary.find(card=>card.term==='Osmosis'&&card.format==='recall').reverseAnswer,'Osmosis');
 }
});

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
 let hang=false,malformed=false,cutoff=false,jobStarted,expire,terminated=false,progressMessage,activeTab='',saved=0,output='cards',sourceText='Class material about cells. Living things are made of cells.';
 const node=()=>({textContent:'',hidden:false,children:[],prepend(...items){this.children.unshift(...items)},append(...items){this.children.push(...items)},
  replaceChildren(...items){this.children=items},scrollIntoView(){},removeAttribute(){},setAttribute(){},focus(){},select(){},setCustomValidity(){},addEventListener(){},classList:{toggle(){}}});
 const panel={dataset:{},querySelectorAll(){return []},querySelector(selector){
  if(!elements.has(selector))elements.set(selector,node());
  return elements.get(selector);
 }};
 const state={cards:[],notebooks:[]};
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
 const materialNodes=new Map();
 const get=id=>{
  if(id==='study-ai')return panel;
  if(!materialNodes.has(id))materialNodes.set(id,node());
  return materialNodes.get(id);
 };
 const editor=node(),editorFields={kind:{value:'cards'},title:node(),content:node()};
 editor.elements=editorFields;editor.reset=()=>{};
 const shelf=get('generated-study');
 shelf.querySelector=()=>editor;
 shelf.after=()=>{};
 const shareForm=node();
 shareForm.elements={friend:node()};shareForm.querySelector=()=>node();
 const createElement=tag=>{
  const result=node();
  if(tag==='dialog'){result.querySelector=()=>shareForm;result.addEventListener=()=>{}}
  return result;
 };
 let deckId='',message='';
 browser.prepareStudyNotebook=(name,text)=>({name,text});
 browser.addStudyNotebook=notebook=>state.notebooks.push(notebook);
 const context=vm.createContext({
  document:{getElementById:get,addEventListener(){},createElement,createTextNode:text=>({textContent:text})},
  state,crypto:webcrypto,TextEncoder,save(){saved++},renderCard(){},go(tab){activeTab=tab},
  window:browser,toast(text){message=text},selectPracticeDeck(id){deckId=id},navigator:{onLine:true,gpu:{requestAdapter:async()=>backend==='gpu'?{}:null}},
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
     const prompt=messages[0].content;
     const guide=prompt.includes('## Concept explanations')?'## Concept explanations\nCells carry out the basic functions of life.\n\n### Worked example\nA bacterium performs life functions.\n## Vocabulary\nCell | The basic unit of life':
      prompt.includes('## Answer key')?(cutoff?'## Memory tips\nDraw a cell.\n## Practice problems\n1. What is a cell?\n2. Is a bacterium alive?\n## Answer key\n1. A basic unit of':
       '## Memory tips\nDraw a cell.\n## Practice problems\n1. What is a cell?\n## Answer key\n1. A cell is the basic unit of life.\nIt performs life functions.'):'';
     const notes=prompt.includes('## Technical details')?'## Technical details\nCells are the basic structural units of organisms.':
      prompt.includes('## Clarifications and exceptions')?'## Clarifications and exceptions\nA membrane is distinct from a cell wall.':'';
     const value=malformed?'I could not prepare your draft.':guide||notes||'## Flashcards\n1. **Question:** A cell is a ____ of life.\n**Answer:** basic unit\n2. Question: Which can reproduce?\nAnswer: Living organisms\nChoices: Rocks | Clouds'+
      '\n## Practice problems\nProblem: Apply this fact about cells.\nAnswer: The cell is a basic unit of life.\nSolution: Use the definition from the source.';
     if(!malformed&&prompt.includes('## Concept explanations')){
      this.onmessage({data:{id,tokens:42,partial:'## Concept explanations\n### Cells\nCells perform life functions.\n### Example\nAn unfinished'}});
      const preview=panel.querySelector('#ai-results');
      assert.match(JSON.stringify(preview),/Cells perform life functions/);
      assert.doesNotMatch(JSON.stringify(preview),/An unfinished/);
     }
     if(cutoff&&prompt.includes('## Answer key'))this.onmessage({data:{id,tokens:280,partial:value}});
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
 const growth=fs.readFileSync('public/study-assets/growth.js','utf8');
 get('topic-search').value='';
 Object.assign(context,{$:selector=>get(selector.slice(1)),LESSONS:[{title:'Starter Biology',subject:'Science'}]});
 vm.runInContext(growth.slice(growth.indexOf('function listTopics()'),growth.indexOf('function openLesson')),context);
 vm.runInContext(fs.readFileSync('public/study-assets/study-materials.js','utf8'),context);
 vm.runInContext(browserSource,context);
 const event={preventDefault(){},currentTarget:materials};
 await materials.onsubmit(event);
 assert.match(status.textContent,/Download model first/);
 assert.equal(workerCalls.length,0);
 await panel.querySelector('#ai-download').onclick();
 await materials.onsubmit(event);
 assert.deepEqual(calls,['download','GET']);
 assert.match(workerCalls[0].messages[1].content,/Class material about cells/);
 assert.equal(activeTab,'cards');
 assert.equal(status.textContent,'Saved in Flashcards.');
 assert.equal(saved,1);
 assert(state.cards.every(card=>card.sourceDeck===deckId&&card.materialKind==='cards'));
 assert(state.cards.some(card=>card.format==='multiple-choice'));
 if(backend==='cpu')assert(state.cards.some(card=>card.format==='fill-in-the-blank'));
 assert.match(workerCalls[0].messages[0].content,/flashcards/);
 output='problems';
 await materials.onsubmit(event);
 const problems=state.cards.filter(card=>card.sourceDeck===deckId);
 assert.equal(problems.length,1);
 assert.equal(problems[0].oneWay,true);
 assert.match(problems[0].solution,/definition from the source/);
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
  assert.match(message,/material recovered so far/);
  assert.match(state.cards.at(-1).answer,/basic unit of life/);
  assert.equal(terminated,true);
  hang=false;output='guide';
  const callsBeforeGuide=workerCalls.length;
  await materials.onsubmit(event);
  assert.equal(workerCalls.length-callsBeforeGuide,2);
  assert.match(state.topicGuides.at(-1).content,/Concept explanations[\s\S]*Worked example[\s\S]*Practice problems[\s\S]*Answer key/);
  assert.notEqual(activeTab,'learn');
  panel.querySelector('#ai-results').children.find(child=>child.textContent==='Open saved guide').onclick();
  assert.equal(activeTab,'learn');
  assert.equal(get('lesson').children[0].textContent,'Study guide');
  const topicNames=()=>get('topic-list').children.map(item=>item.children[0]?.textContent);
  assert.deepEqual(topicNames(),['Study guide','Starter Biology']);
  get('topic-search').value='guide';
  browser.refreshStudyTopics();
  assert.deepEqual(topicNames(),['Study guide']);

  const savedGuides=state.topicGuides.length,firstCutoffCall=workerCalls.length;
  cutoff=true;
  await materials.onsubmit(event);
  assert.equal(state.topicGuides.length,savedGuides+1);
  assert.match(status.textContent,/Saved in Topic guides/);
  assert.equal(workerCalls.length-firstCutoffCall,2);
  assert.match(state.topicGuides.at(-1).remarks,/Some sections or answers may be missing/);
  assert.doesNotMatch(state.topicGuides.at(-1).content,/A basic unit of$/);
  assert.match(state.topicGuides.at(-1).content,/## Practice problems[\s\S]*Is a bacterium alive\?/);
  cutoff=false;
  output='notes';
  const callsBeforeNotes=workerCalls.length;
  await materials.onsubmit(event);
  assert.equal(workerCalls.length-callsBeforeNotes,2);
  assert.match(state.notebooks.at(-1).text,/Technical details[\s\S]*Clarifications and exceptions/);
  assert.equal(activeTab,'notes');
  malformed=true;
  output='guide';
  await materials.onsubmit(event);
  assert.match(state.topicGuides.at(-1).remarks,/Saved a review from your source text/);
  assert.match(state.topicGuides.at(-1).content,/Living things are made of cells/);
  assert.match(state.topicGuides.at(-1).content,/## Practice problems[\s\S]*## Answer key/);
  for(output of ['cards','notes','problems'])await materials.onsubmit(event);
  assert.equal(status.textContent,'Saved in Flashcards.');
  assert.match(state.notebooks.at(-1).text,/Living things are made of cells/);
  assert(state.cards.some(card=>card.sourceDeck===deckId&&card.materialKind==='problems'));
  sourceText='Osmosis: movement of water across a membrane.\nExample: Osmosis moves water into a plant cell.\nDiffusion — movement from high to low concentration.\nExample: Diffusion spreads perfume through the room.\nHomeostasis: regulation of internal conditions.\nExample: Sweating helps the body maintain homeostasis.';
  output='cards';await materials.onsubmit(event);
  const vocabulary=state.cards.filter(card=>card.sourceDeck===deckId&&card.term);
  assert.equal(vocabulary.length,6);
  const osmosis=vocabulary.find(card=>card.term==='Osmosis'&&card.format==='fill-in-the-blank');
  assert.equal(osmosis.question,'____ moves water into a plant cell.');
  assert.equal(osmosis.reverseAnswer,'Osmosis moves water into a plant cell.');
  assert.equal(vocabulary.find(card=>card.term==='Osmosis'&&card.format==='recall').reverseAnswer,'Osmosis');
 }
 browser.studyMaterials.saveGenerated({title:'Spine health',guide:[
  '## Key concepts','### Screening','A screening exam checks spinal symmetry.',
  'Scoliosis: A lateral curve of the spine.',
  '## Vocabulary','| Term | Definition | Wrong choice | Wrong choice |','| --- | --- | --- | --- |',
  'Definition: Unlabeled example',
  '| Scoliosis | A lateral curve of the spine. | A fracture | A sprain |',
  'scoliosis | A duplicate definition | Another condition',
  '### Vertebra','Definition: An individual bone of the spine.',
  '## Memory tips','Sketch the spine.'
 ].join('\n')},['guide']);
 const deck=get('lesson').children.find(item=>item.className==='guide-deck');
 const [,stage,navigation]=deck.children;
 const titles=[];
 for(let i=0;i<deck.children[0].max;i++){
  titles.push(stage.children[0].children[1].textContent);
  assert.doesNotMatch(JSON.stringify(stage),/Unlabeled example|A duplicate definition|What does “Definition” mean/);
  if(i===0)assert.doesNotMatch(JSON.stringify(stage),/A lateral curve/);
  navigation.children[2].onclick();
 }
 assert.deepEqual(titles,['Screening','Scoliosis','Vertebra','What does “Scoliosis” mean?','What does “Vertebra” mean?','Memory tips']);
 browser.studyMaterials.openEditor('cards');
 editorFields.title.value='Handwritten set';
 editorFields.content.value='Mitosis <> Cell division\nThe {{nucleus}} contains DNA\nAnswer << Question';
 editor.onsubmit(event);
 const manual=state.cards.filter(card=>card.sourceDeck===deckId);
 assert.equal(manual.length,3);
 assert.equal(manual[0].oneWay,undefined);
 assert.equal(manual[1].format,'fill-in-the-blank');
 assert.equal(manual[2].question,'Question');
 assert.equal(manual[2].oneWay,true);
 const row=node(),shared={kind:'notes',title:'Shared notes',content:'Notes from a friend'};
 assert.equal(browser.studyMaterials.renderMessage(row,shared,17,false),true);
 row.children.find(child=>child.textContent==='Save to my materials').onclick();
 assert.equal(state.notebooks.at(-1).name,'Shared notes');
 const duplicate=node();
 browser.studyMaterials.renderMessage(duplicate,shared,17,false);
 assert.equal(duplicate.children.find(child=>child.textContent==='Saved').disabled,true);

});

test('guide-only requests ask for a lesson with worked examples and a separate answer key',async()=>{
 const guide='## Concept explanations\nHow cells work.\n\n## Worked examples\nAn example with reasoning.\n\n## Practice problems\n1. Apply the idea.\n\n## Answer key\n1. Explain the result.';
 const h=setup({title:'Cells',cards:[],guide,notes:'',problems:[],remarks:''});
 const response=await h.send({...material,outputs:['guide'],files:[],links:[]});
 assert.equal(response.status,200);
 assert.equal((await response.json()).guide,guide);
 assert.match(h.calls[0].body.instructions,/self-contained lesson in the guide field/);
 assert.match(h.calls[0].body.instructions,/step by step/);
 assert.match(h.calls[0].body.instructions,/separate Answer key section/);
 assert.match(h.calls[0].body.instructions,/plausible incorrect definition/);
 assert.match(h.calls[0].body.instructions,/formal technical reference/);
 assert.match(h.calls[0].body.instructions,/assumptions, exceptions, units, or edge cases/);
});

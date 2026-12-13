'use strict';
(()=>{
const el=id=>document.getElementById(id);
const labels={cards:'Flashcards',problems:'Practice problems',guide:'Topic guide',notes:'Notes'};
const destinations={cards:'cards',problems:'cards',guide:'learn',notes:'notes'};
const types=Object.keys(labels);
const text=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
const make=(tag,value='')=>{const node=document.createElement(tag);node.textContent=value;return node};
const button=(label,action)=>{const control=make('button',label);control.type='button';control.onclick=action;return control};
if(!Array.isArray(state.topicGuides))state.topicGuides=[];

function parseCards(source,kind){
 const cards=[];
 for(const [index,raw] of source.split(/\r?\n/).entries()){
  const line=raw.trim().replace(/^[-*]\s+/,'');
  if(!line)continue;
  const pair=/^(.+?)\s*(>>|==|<<|<>|::|:>|:<)\s*(.+)$/.exec(line);
  if(pair&&pair[1].trim()&&pair[3].trim()){
   const [,front,separator,back]=pair;
   const reverse=separator==='<<'||separator===':<';
   const twoWay=separator==='<>'||separator==='::';
   cards.push({question:reverse?back:front,answer:reverse?front:back,oneWay:kind==='problems'||!twoWay});
   continue;
  }
  const blanks=[...line.matchAll(/\{\{([^{}]+)\}\}/g)];
  if(kind==='cards'&&blanks.length){
   for(const blank of blanks)cards.push({question:(line.slice(0,blank.index)+'____'+line.slice(blank.index+blank[0].length)).replace(/\{\{([^{}]+)\}\}/g,'$1'),answer:blank[1],format:'fill-in-the-blank',oneWay:true});
   continue;
  }
  throw Error('Line '+(index+1)+' needs a question and answer separated by >>'+(kind==='cards'?' or another supported marker.':'.'));
 }
 if(!cards.length)throw Error('Add at least one question and answer.');
 if(cards.length>100)throw Error('Save up to 100 cards at a time.');
 if(cards.some(card=>card.question.trim().length>300||card.answer.trim().length>800))throw Error('Keep questions within 300 characters and answers within 800.');
 return cards;
}
function cleanMaterial(raw){
 if(!types.includes(raw?.kind))return null;
 const title=text(raw.title,60);
 if(!title)return null;
 if(raw.kind==='guide'||raw.kind==='notes'){
  const content=text(raw.content,raw.kind==='notes'?30000:11000);
  if(!content)return null;
  const result={kind:raw.kind,title,content};
  if(window.studyNotebookFonts?.valid(raw.font))result.font=raw.font;
  if(Array.isArray(raw.delta?.ops)){
   const delta=window.StudyNotebookEditor?.cleanDelta(raw.delta);
   if(delta?.ops.map(op=>op.insert).join('').trim())result.delta=delta;
  }
  return result;
 }
 if(!Array.isArray(raw.cards))return null;
 const cards=raw.cards.slice(0,100).map(card=>{
  const result=window.StudyCardFormats.tidy(card);
  if(!result)return null;
  if(card.oneWay===true||raw.kind==='problems')result.oneWay=true;
  const solution=text(card.solution,2000);
  if(solution)result.solution=solution;
  return result;
 }).filter(Boolean);
 return cards.length?{kind:raw.kind,title,cards}:null;
}
function saveItems(items,{open=true,receipt='',legacy=false,replaceId=''}={}){
 const clean=items.map(cleanMaterial);
 if(!clean.length||clean.some(item=>!item))throw Error('Add readable material before saving.');
 const titles=new Map(legacy?(state.generatedStudy||[]).map(record=>[record.id,record.title]):[]);
 const cards=state.cards.map(card=>!card.sourceTitle&&titles.has(card.sourceDeck)?{...card,sourceTitle:titles.get(card.sourceDeck)}:card);
 const guides=state.topicGuides.slice(),notebooks=[];
 const saved=[];
 for(const [position,item] of clean.entries()){
  const id=item.kind==='guide'&&replaceId?replaceId:crypto.randomUUID();
  if(item.kind==='cards'||item.kind==='problems'){
   if(cards.length+item.cards.length>5000)throw Error('Your flashcard library is full.');
   cards.push(...item.cards.map(card=>({...card,sourceDeck:id,sourceTitle:item.title,materialKind:item.kind})));
  }else if(item.kind==='guide'){
   const index=guides.findIndex(guide=>guide.id===id);
   const record={...guides[index],id,title:item.title,content:item.content,
    font:item.font,delta:item.delta};
   const {remarks,sources}=items[position];
   if(remarks)record.remarks=text(remarks,2000);
   if(Array.isArray(sources))record.sources=sources.slice(0,12);
   if(index<0)guides.push(record);else guides[index]=record;
  }else{
   notebooks.push(window.prepareStudyNotebook(item.title,item.content,item));
  }
  saved.push({id,kind:item.kind});
 }
 const receipts=[...(Array.isArray(state.studyMaterialReceipts)?state.studyMaterialReceipts:[]),...(receipt?[receipt]:[])];
 const snapshot={...state,cards,topicGuides:guides,notebooks:[...state.notebooks,...notebooks],studyMaterialReceipts:receipts};
 if(legacy)delete snapshot.generatedStudy;
 if(new TextEncoder().encode(JSON.stringify(snapshot)).length>950000)throw Error('Your workspace is almost full. Free up space before saving this material.');
 Object.assign(state,{cards,topicGuides:guides,studyMaterialReceipts:receipts});
 for(const notebook of notebooks)window.addStudyNotebook(notebook,{open:open&&notebook===notebooks.at(-1)});
 if(legacy)delete state.generatedStudy;
 save();
 window.updatePracticeSets?.();
 window.refreshStudyTopics?.();
 if(open){
  const {kind,id}=saved[0];
  go(destinations[kind]);
  if(kind==='guide')openGuide(id);
  if(kind==='cards'||kind==='problems')selectPracticeDeck(id);
 }
 return saved;
}
function fromGenerated(record,outputs){
 const items=[],title=record.title||'Study materials';
 if(outputs.includes('cards')&&record.cards?.length)items.push({kind:'cards',title,cards:record.cards});
 if(outputs.includes('problems')&&record.problems?.length)items.push({kind:'problems',title,cards:record.problems.map(problem=>({
  question:problem.prompt,answer:problem.answer,solution:problem.solution,oneWay:true
 }))});
 if(outputs.includes('guide')&&record.guide)items.push({kind:'guide',title,content:record.guide,remarks:record.remarks,sources:record.sources});
 if(outputs.includes('notes')&&record.notes)items.push({kind:'notes',title,content:record.notes});
 return items;
}

const panel=el('generated-study');
const guidePanel=el('lesson');
panel.innerHTML=`
<h2>Create study materials</h2>
<form class="material-form">
 <label>Material type<select name="kind"><option value="cards">Flashcards</option><option value="problems">Practice problems</option><option value="guide">Topic guide</option><option value="notes">Notes</option></select></label>
 <label>Title<input name="title" maxlength="60" required></label>
 <label id="material-plain-field">Content<textarea name="content" rows="10" maxlength="30000" aria-describedby="material-help" required></textarea></label>
 <div id="material-rich-field" hidden>
  <div class="material-format-bar" role="group" aria-label="Document formatting">
   <label>Paragraph style<select id="material-paragraph-style">
    <option value="">Body text</option><option value="1">Title</option><option value="2">Heading 1</option><option value="3">Heading 2</option><option value="4">Heading 3</option>
   </select></label>
  </div>
  <div id="material-tools"></div>
  <div id="material-rich-editor"></div>
 </div>
 <small id="material-help"></small>
 <div class="material-actions"><button class="primary" type="submit">Save material</button><button type="button" id="material-new">Start new</button></div>
 <p role="status" id="material-status"></p>
</form>`;
const form=panel.querySelector('form'),fields=form.elements,notice=el('material-status');
let editingGuide='',usingRich=false,draftFont='Arial',draftDelta=null;
const plainField=el('material-plain-field'),richField=el('material-rich-field'),style=el('material-paragraph-style');
const editorElement=el('material-rich-editor');
const rich=window.StudyNotebookEditor?.create(editorElement,()=>{notice.textContent=''},{headings:true,label:'Material content'});
let applyDraftFont=font=>{draftFont=font};
if(rich){
 rich.onFormatsChange(formats=>{style.value=String(formats.header||'')});
 style.onchange=()=>rich.format('header',Number(style.value)||false);
 const template=el('notebook-toolbar');
 if(template&&window.bindStudyNotebookTools&&window.studyNotebookFonts){
  const toolbar=template.cloneNode(true);
  toolbar.hidden=false;
  toolbar.setAttribute('aria-label','Material formatting');
  toolbar.querySelectorAll('[id]').forEach(node=>{node.id='material-'+node.id});
  toolbar.removeAttribute('id');
  for(const menu of toolbar.querySelectorAll('details'))menu.open=false;
  const fontList=toolbar.querySelector('#material-notebook-font');
  const summary=toolbar.querySelector('#material-notebook-font-current');
  const fontStatus=toolbar.querySelector('#material-notebook-font-status');
  fontList.replaceChildren();fontStatus.textContent='';
  el('material-tools').append(toolbar);
  window.bindStudyNotebookTools(toolbar,rich);
  const fonts=window.studyNotebookFonts;
  fonts.setup(fontList,summary,()=>draftFont,font=>setDraftFont(font));
  function setDraftFont(font){
   draftFont=font;
   summary.textContent=font;
   fonts.preview(summary,font);
   fonts.apply(font,editorElement);
  }
  setDraftFont(draftFont);
  applyDraftFont=setDraftFont;
 }
}
function configure(){
 const kind=fields.kind.value,content=fields.content;
 const next=!!rich&&(kind==='guide'||kind==='notes');
 if(next&&!usingRich)rich.load(draftDelta||window.StudyNotebookEditor.fromHeadings(content.value));
 if(!next&&usingRich){
  draftDelta=rich.delta();
  content.value=window.StudyNotebookEditor.toHeadings(draftDelta);
 }
 if(!next)content.oninput=()=>{draftDelta=null};
 usingRich=next;
 plainField.hidden=usingRich;
 richField.hidden=!usingRich;
 content.required=!usingRich;
 content.disabled=usingRich;
 content.maxLength=kind==='guide'?11000:30000;
 el('material-help').textContent=kind==='cards'?'One card per line. Use >> or == for forward, << for reverse, <> or :: for both directions, and {{word}} for a blank.':
  kind==='problems'?'Enter one problem per line as Question >> Answer. Practice problems are always question first.':
  kind==='guide'?(usingRich?'Use headings for Concept review, Vocabulary, Memory tips, Practice questions, and Answer key. For vocabulary, write Term | Definition | Wrong choice | Wrong choice, one term per line.':'Use # for a title and ## through #### for headings.'):'Your notes will open as a new notebook.';
}
function openEditor(kind='cards',guide=null){
 form.reset();usingRich=false;draftDelta=guide?.delta||null;notice.textContent='';
 applyDraftFont(window.studyNotebookFonts?.valid(guide?.font)?guide.font:'Arial');
 editingGuide=guide?.id||'';
 fields.kind.value=kind;
 fields.kind.disabled=!!editingGuide;
 if(guide){fields.title.value=guide.title;fields.content.value=guide.content}
 configure();go('generated-study');fields.title.focus();
}
fields.kind.onchange=configure;
el('material-new').onclick=()=>openEditor(fields.kind.value);
form.onsubmit=event=>{
 event.preventDefault();
 try{
  const kind=fields.kind.value,title=fields.title.value;
  const delta=usingRich?rich.delta():undefined;
  const content=delta?window.StudyNotebookEditor.toHeadings(delta):fields.content.value;
  const limit=kind==='guide'?11000:30000;
  if(content.length>limit)throw Error('Keep this material within '+limit.toLocaleString()+' characters.');
  const item=kind==='cards'||kind==='problems'?{kind,title,cards:parseCards(content,kind)}:{kind,title,content,delta,font:usingRich?draftFont:undefined};
  saveItems([item],{replaceId:editingGuide});
  form.reset();usingRich=false;draftDelta=null;applyDraftFont('Arial');editingGuide='';fields.kind.disabled=false;configure();
  notice.textContent='Material saved.';
 }catch(error){notice.textContent=error.message}
};
configure();

function guideBody(content,delta,font){
 const copy=make('div');
 copy.className='study-ai-guide';
 if(font)window.studyNotebookFonts?.apply(font,copy);
 if(delta&&window.StudyNotebookEditor){
  const reader=window.StudyNotebookEditor.create(copy,()=>{},{headings:true,label:'Topic guide'});
  if(reader){reader.load(delta);reader.enable(false);return copy}
 }
 if(window.StudyGuideFormat){window.StudyGuideFormat.block(copy,content);return copy}
 let paragraph=[];
 const flush=()=>{if(paragraph.length)copy.append(make('p',paragraph.join('\n')));paragraph=[]};
 for(const line of content.split('\n')){
  const heading=/^#{1,6}\s+(.+)$/.exec(line.trim());
  if(heading){
   flush();
   const level=Math.min(4,line.trim().match(/^#+/)[0].length);
   const title=make('h'+(level+1),heading[1]);
   title.className='material-heading-'+level;
   copy.append(title);
  }
  else if(!line.trim())flush();
  else paragraph.push(line);
 }
 flush();
 return copy;
}
function guideSlides(content,preview=false){
 const sections={review:[],vocabulary:[],tips:[],questions:[],answers:[]};
 let section='review',title='',lines=[];
 function finish(){
  const body=lines.join('\n').trim();
  if(body)sections[section].push({title,body});
  lines=[];
 }
 for(const raw of content.split('\n')){
  const heading=/^\s*#{1,6}\s+(.+)$/.exec(raw);
  const label=(heading?.[1]||raw).trim().replace(/^\*\*(.+)\*\*$/,'$1').replace(/:$/,'');
  const kind=/^(?:concept explanations|review|concept review|key concepts|key points from your material)$/i.test(label)?'review':
   /^(?:key terms|vocabulary|glossary)$/i.test(label)?'vocabulary':
   /^(?:memory tips|memorization hacks|study tips|mnemonics)$/i.test(label)?'tips':
   /^(?:practice questions|practice problems|quick review|questions)$/i.test(label)?'questions':
   /^(?:answers|answer key|solutions)$/i.test(label)?'answers':'';
  if(kind||heading){
   finish();
   if(kind)section=kind;
   title=kind?'':label;
  }else lines.push(raw);
 }
 finish();
 const terms=[];
 const names=new Set();
 const unmark=value=>value.trim().replace(/\*\*/g,'');
 const termKey=value=>unmark(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const placeholder=/^(?:term|vocabulary(?: term)?|key terms?|word|definition(?: of (?:the )?term| \d+)?|meaning|answer|correct answer|wrong (?:choice|answer|definition)(?: \d+)?|(?:incorrect|distractor)(?: (?:answer|definition|choice))?(?: \d+)?|example|notes?|(?:key )?concept|explanation|n a|tbd)$/i;
 function addTerm(rawTerm,rawDefinition,wrong=[]){
  const term=unmark(rawTerm).replace(/^(?:term|word)\s*:\s*/i,'');
  const definition=unmark(rawDefinition).replace(/^(?:definition|meaning|correct answer)\s*:\s*/i,'');
  const key=termKey(term),meaning=termKey(definition);
  if(!key||!meaning||!/[\p{L}]/u.test(term)||term.length>100||placeholder.test(key)||placeholder.test(meaning)||key===meaning||names.has(key))return false;
  names.add(key);
  const distractors=wrong.map(value=>unmark(value).replace(/^(?:wrong (?:definition|choice|answer)|distractor)\s*:\s*/i,''))
   .filter(value=>termKey(value)&&!placeholder.test(termKey(value)));
  terms.push({term,definition,distractors});
  return true;
 }
 for(const {title,body} of sections.vocabulary){
  let entries=0;
  const definitionLines=[];
  for(const line of body.split('\n')){
   const clean=unmark(line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/,''));
   if(!clean)continue;
   if(clean.includes('|')){
    const [term,definition,...wrong]=clean.replace(/^\|\s*|\s*\|$/g,'').split('|').map(value=>value.trim());
    if(term&&definition&&addTerm(term,definition,wrong))entries++;
    continue;
   }
   const definition=/^(?:definition|meaning)\s*:\s*(.+)$/i.exec(clean);
   if(definition){definitionLines.push(definition[1]);continue}
   const pair=/^([^:–—]+)\s*[:–—]\s*(.+)$/.exec(clean);
   if(pair&&addTerm(pair[1],pair[2]))entries++;
   else if(!pair)definitionLines.push(clean);
  }
  if(!entries&&title&&definitionLines.length)addTerm(title,definitionLines.join(' '));
 }

 const slides=[];
 const glossary=new Map(terms.map(entry=>[termKey(entry.term),termKey(entry.definition)]));
 for(const item of sections.review){
  const paragraphs=item.body.split(/\n\s*\n/).filter(Boolean).map(paragraph=>
   paragraph.split('\n').filter(line=>{
    const pair=/^\s*(?:[-*•]\s+)?([^:–—]+)\s*[:–—]\s*(.+)$/.exec(unmark(line));
    return !pair||glossary.get(termKey(pair[1]))!==termKey(pair[2]);
   }).join('\n').trim()).filter(Boolean);
  if(!paragraphs.length)continue;
  if(paragraphs.length===1&&glossary.get(termKey(item.title))===termKey(paragraphs[0]))continue;
  if(!item.title&&paragraphs.length>1){
   for(const body of paragraphs)slides.push({stage:'Concept review',title:'Review',body});
  }else slides.push({stage:'Concept review',title:item.title||'Review',body:paragraphs.join('\n\n')});
 }
 for(const entry of terms)slides.push({stage:'Vocabulary',title:entry.term,body:entry.definition});
 for(const [index,entry] of terms.entries()){
  const choices=uniqueOptions([...entry.distractors,...terms.filter(term=>term!==entry).map(term=>term.definition)],entry.definition);
  if(choices.length){
   const options=choices.slice(0,3);
   options.splice(index%(options.length+1),0,entry.definition);
   slides.push({stage:'Vocabulary quiz',title:'What does “'+entry.term+'” mean?',options,answer:entry.definition});
  }else{
   const other=uniqueOptions(sections.review.map(item=>item.title).filter(Boolean),entry.term).slice(0,3);
   if(!other.length)other.push('None of the listed terms');
   other.splice(index%(other.length+1),0,entry.term);
   slides.push({stage:'Vocabulary quiz',title:'Which term matches this definition?',body:entry.definition,options:other,answer:entry.term});
  }
 }

 if(!preview&&!sections.tips.length&&slides.length){
  const focus=terms[0]?.term||sections.review.find(item=>item.title)?.title;
  const body=focus?'Explain “'+focus+'” out loud from memory. Then reread the guide and add one detail you missed.':
   'Close the guide and explain the main idea in one sentence. Reopen it, check what you missed, and try again tomorrow.';
  sections.tips.push({body});
 }
 for(const [key,label] of [['tips','Memory tips'],['questions','Practice questions'],['answers','Answer key']]){
  if(!sections[key].length)continue;
  const body=sections[key].map(item=>[item.title,item.body].filter(Boolean).join('\n')).join('\n\n');
  slides.push({stage:label,title:label,body});
 }
 return slides;
}
function uniqueOptions(values,answer){
 const seen=new Set([answer.toLowerCase()]);
 return values.filter(value=>{
  if(!value||seen.has(value.toLowerCase()))return false;
  seen.add(value.toLowerCase());return true;
 });
}
function studyGuideDeck(guide,live){
 let slides=guideSlides(guide.content,!!live);
 if(!slides.length)return guideBody(guide.content,guide.delta,guide.font);
 const deck=make('section'),progress=make('progress'),stage=make('div'),counter=make('p');
 const navigation=make('div'),answers=new Map();
 const back=button('← Back',()=>turn(-1)),next=button('Next →',()=>turn(1));
 const restart=button('Start over',()=>{answers.clear();index=0;draw(true)});
 let index=0,direction=1;
 deck.className='guide-deck';
 deck.setAttribute('aria-label','Interactive study guide');
 progress.setAttribute('aria-label','Guide progress');
 progress.max=slides.length;
 stage.className='guide-slide-stage';
 counter.className='guide-slide-counter';
 navigation.className='guide-slide-navigation';
 navigation.append(back,counter,next,restart);
 deck.append(progress,stage,navigation);
 function turn(offset){
  const wanted=index+offset;
  if(wanted<0||wanted>=slides.length)return;
  direction=offset;index=wanted;draw(true);
 }
 deck.addEventListener('keydown',event=>{
  if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  const offset=event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0;
  if(offset){event.preventDefault();turn(offset)}
 });
 function updateControls(){
  progress.max=slides.length;
  progress.value=index+1;
  counter.textContent=(index+1)+' / '+slides.length+(live?.pending?' ready':'');
  back.disabled=index===0;
  next.hidden=index===slides.length-1&&!live?.pending;
  next.disabled=index===slides.length-1;
  restart.hidden=!!live?.pending||index!==slides.length-1;
 }
 if(live)live.update=(content,pending)=>{
  const incoming=guideSlides(content,pending);
  if(!incoming.length)return;
  const current=JSON.stringify(slides[index]);
  slides=incoming;
  index=Math.min(index,slides.length-1);
  live.pending=pending;
  if(current!==JSON.stringify(slides[index]))draw(false);
  else updateControls();
 };
 function draw(focus){
  const slide=slides[index],page=make('article'),label=make('p',slide.stage),title=make('h3',slide.title);
  page.className='guide-slide'+(direction<0?' guide-slide-back':'');
  if(guide.font)window.studyNotebookFonts?.apply(guide.font,page);
  label.className='guide-slide-stage-label';
  title.tabIndex=-1;
  window.StudyGuideFormat?.inline(title,slide.title);
  page.append(label,title);
  if(slide.body)page.append(guideBody(slide.body));
  if(slide.options){
   const options=make('div'),feedback=make('p');
   options.className='guide-quiz-options';
   feedback.className='guide-quiz-feedback';
   feedback.setAttribute('role','status');
   function mark(choice){
    answers.set(index,choice);
    for(const [position,option] of Array.from(options.children).entries()){
     const value=slide.options[position];
     option.setAttribute('aria-pressed',String(value===choice));
     option.classList.toggle('correct',value===slide.answer);
     option.classList.toggle('incorrect',value===choice&&choice!==slide.answer);
     option.setAttribute('aria-disabled','true');
    }
    feedback.textContent=choice===slide.answer?'Correct.':'Correct answer: '+slide.answer;
    window.StudyGuideFormat?.inline(feedback,feedback.textContent);
   }
   for(const value of slide.options){
    const option=button(value,()=>{if(!answers.has(index))mark(value)});
    window.StudyGuideFormat?.inline(option,value);
    option.setAttribute('aria-pressed','false');options.append(option);
   }
   page.append(options,feedback);
   if(answers.has(index))mark(answers.get(index));
  }
  stage.replaceChildren(page);
  updateControls();
  if(focus)title.focus({preventScroll:true});
 }
 draw(false);
 return deck;
}
function openGuide(id){
 const current=state.topicGuides.find(guide=>guide.id===id);
 if(!current)return;
 guidePanel.hidden=false;
 guidePanel.replaceChildren(make('h2',current.title));
 const actions=make('div');actions.className='material-actions';
 actions.append(button('Edit',()=>openEditor('guide',current)),button('Share',()=>share({...current,kind:'guide'})),
  button('Delete',()=>{
   if(!window.confirm('Delete “'+current.title+'”?'))return;
   state.topicGuides=state.topicGuides.filter(guide=>guide!==current);
   guidePanel.hidden=true;guidePanel.replaceChildren();save();window.refreshStudyTopics?.();
  }));
 guidePanel.append(actions);
 if(current.remarks)guidePanel.append(make('p',current.remarks));
 guidePanel.append(studyGuideDeck(current));
 const full=make('details'),summary=make('summary','Read full guide');
 full.className='guide-full-text';
 full.append(summary);
 full.addEventListener('toggle',()=>{
  if(full.open&&full.childElementCount===1)full.append(guideBody(current.content,current.delta,current.font));
 });
 guidePanel.append(full);
 if(current.sources?.length){
  const links=make('ul');
  for(const source of current.sources){
   let url;
   try{url=new URL(source?.url)}catch{continue}
   if(!['https:','http:'].includes(url.protocol))continue;
   const link=make('a',text(source.title,180)||url.hostname),entry=make('li');
   link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';
   entry.append(link);links.append(entry);
  }
  if(links.childElementCount)guidePanel.append(make('h4','Sources'),links);
 }
 guidePanel.scrollIntoView({block:'start'});
}

const dialog=make('dialog');
dialog.className='schedule-dialog';
dialog.innerHTML=`<form><h3>Share with a friend</h3><p id="material-share-description"></p><label>Friend<select name="friend" required></select></label>
<div class="material-actions"><button class="primary" type="submit">Send copy</button><button type="button" id="material-share-cancel">Cancel</button></div>
<p role="status" id="material-share-status"></p></form>`;
panel.after(dialog);
const shareForm=dialog.querySelector('form'),friend=shareForm.elements.friend;
const send=shareForm.querySelector('[type=submit]'),shareStatus=el('material-share-status');
let outbound=null;
el('material-share-cancel').onclick=()=>dialog.close();
async function api(path,body){
 const response=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'Could not share the material.');
 return result;
}
async function share(raw){
 if(dialog.open)return;
 const oversized=raw.cards?.length>100||raw.kind==='notes'&&raw.content?.length>30000;
 const material=oversized?null:cleanMaterial(raw);
 shareStatus.textContent='Loading friends…';friend.replaceChildren();send.disabled=true;
 el('material-share-description').textContent=material?(material.kind==='notes'?'Send the notebook’s text as a copy in Friends & messages.':'Send “'+material.title+'” as a copy in Friends & messages.'):oversized?'Send up to 100 cards or 30,000 characters of notebook text per copy.':'Add content before sharing.';
 dialog.showModal();
 if(!material){shareStatus.textContent='';return}
 const draft={material,nonce:crypto.randomUUID()};
 outbound=draft;
 try{
  const result=await api('/api/friends');
  if(!dialog.open||outbound!==draft)return;
  for(const person of result.connections.filter(person=>person.status==='accepted')){
   const option=make('option',person.name+' (@'+person.username+')');option.value=person.id;friend.append(option);
  }
  send.disabled=!friend.options.length;
  shareStatus.textContent=send.disabled?'Add an accepted friend first.':'';
 }catch(error){if(outbound===draft)shareStatus.textContent=error.message}
}
dialog.addEventListener('close',()=>{outbound=null});
shareForm.onsubmit=async event=>{
 event.preventDefault();
 if(send.disabled||!outbound)return;
 const draft=outbound;
 send.disabled=true;
 try{
  await api('/api/messages',{...draft,friend:friend.value});
  if(outbound===draft)shareStatus.textContent='Sent. Your friend can save it from your chat.';
 }catch(error){if(outbound===draft){shareStatus.textContent=error.message;send.disabled=false}}
};
function renderMessage(row,raw,id,own){
 const material=cleanMaterial(raw);
 if(!material)return false;
 row.append(make('strong',material.title),make('p',labels[material.kind]+' · Shared copy'));
 if(!own){
  const receipt='message:'+id;
  const imported=()=>state.studyMaterialReceipts?.includes(receipt);
  const status=make('p');status.setAttribute('role','status');
  const accept=button(imported()?'Saved':'Save to my materials',()=>{
   if(imported())return;
   try{
    saveItems([material],{receipt,open:false});
    accept.disabled=true;accept.textContent='Saved';
    status.textContent='Saved in '+({cards:'Flashcards',problems:'Flashcards',guide:'Topic guides',notes:'My notebooks'})[material.kind]+'.';
   }catch(error){status.textContent=error.message}
  });
  accept.disabled=!!imported();
  row.append(accept,status);
 }
 return true;
}
window.studyMaterials={openEditor,openGuide,share,renderMessage,
 previewGuide(content){
  const live={pending:true},element=studyGuideDeck({content},live);
  return live.update?{element,update:live.update}:null;
 },
 showGuide(id){go('learn');openGuide(id)},
 saveGenerated(record,outputs,options){
 return saveItems(fromGenerated(record,outputs),options);
}};
el('write-topic-guide').onclick=()=>openEditor('guide');
window.refreshStudyTopics?.();
const legacy=(Array.isArray(state.generatedStudy)?state.generatedStudy:[]).flatMap(record=>record?fromGenerated(record,['guide','notes','problems']):[]);
if(legacy.length){
 try{saveItems(legacy,{open:false,legacy:true})}
 catch(error){notice.textContent='Older study materials could not be moved. '+error.message}
}
})();

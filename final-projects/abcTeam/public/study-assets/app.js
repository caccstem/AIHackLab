'use strict';
const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);
let storageOK=true, state=window.studyInitialState||{tasks:[],cards:[],notes:'',sessions:0};
function save(){window.queueStudySave(state);window.studySchedule?.refresh()}
function toast(message){$('#toast').textContent=message;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',4000)}
$('#date').textContent=new Date().toLocaleDateString(window.studyLocale||undefined,{weekday:'long',month:'long',day:'numeric'});
let studySection='learn';
function go(tab){if(tab==='todo-list')tab='planner';if(tab==='language-practice')tab='learn';const studyModes=['learn','cards','generated-study','guide'];if(studyModes.includes(tab))studySection=tab;const main=tab==='study'||studyModes.includes(tab)?'study':tab,actual=main==='study'?studySection:main;document.body.dataset.activeTab=actual;$$('.view').forEach(v=>v.hidden=v.id!==main);for(const id of studyModes)$('#'+id).hidden=id!==studySection;$$('aside nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===main));$$('.study-subnav button').forEach(b=>{const selected=b.dataset.go===studySection;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected))});document.dispatchEvent(new CustomEvent('study-tab-change',{detail:{tab:actual}}))}
$$('[data-tab]').forEach(b=>b.onclick=()=>go(b.dataset.tab));$$('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));$('#jump-focus').onclick=()=>{go('dashboard');$('#focus').scrollIntoView({behavior:'smooth',block:'center'});$('#start').focus()};
const mergedTasks=window.StudyTasks.merge(state.tasks,state.todos);state.tasks=mergedTasks.tasks;state.todos=[];if(mergedTasks.migrated)save();
function renderTasks(){window.renderPlanner?.()}
let duration=25,remaining=1500,running=false,end=0,mode=25;
function showTimer(){const s=Math.max(0,remaining);$('#timer').textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');$('#start').textContent=running?'Ⅱ  Pause':remaining===duration*60?'▶  Start '+(mode===25?'focusing':'break'):'▶  Resume'}
function pause(){if(running)remaining=Math.max(0,Math.ceil((end-Date.now())/1000));running=false;showTimer()}
$('#start').onclick=()=>{window.studyAlarm?.stop();if(running)pause();else{if(remaining<=0)remaining=duration*60;running=true;end=Date.now()+remaining*1000;showTimer()}};
$('#reset').onclick=()=>{window.studyAlarm?.stop();running=false;remaining=duration*60;showTimer()};
$$('[data-mode]').forEach(b=>b.onclick=()=>{running=false;mode=Number(b.dataset.mode);duration=mode;remaining=duration*60;$('#minutes').value=duration;$$('[data-mode]').forEach(x=>x.classList.toggle('selected',x===b));$('#timer-caption').textContent=mode===25?'Pick one task. Give it your attention.':'Stretch, get some water, and rest your eyes.';showTimer()});
$('#minutes').onchange=()=>{const n=Number($('#minutes').value);if(!Number.isInteger(n)||n<1||n>120){$('#minutes').value=duration;return}running=false;duration=n;remaining=n*60;showTimer()};
setInterval(()=>{if(!running)return;remaining=Math.max(0,Math.ceil((end-Date.now())/1000));if(remaining===0){running=false;window.studyAlarm?.ring(mode===25?'Focus session complete!':'Break complete!');if(mode===25){state.sessions++;state.focusMinutes=(state.focusMinutes||0)+duration;activity("minutes",duration);save();renderTasks();toast('Focus session complete! Your grove is growing. Take a break.')}else toast('Break complete. Ready for your next small step?')}showTimer()},250);
$('#notebook').value=state.notes;$('#notebook').oninput=()=>{state.notes=$('#notebook').value;save();$('#note-status').textContent='Saving to your account…'};
let current=0,flipped=false,activeCardDeck='',shownCard=null;
function cardDirection(){return $('#card-direction')?.value||'front'}
function practiceCards(){return activeCardDeck?state.cards.filter(c=>c.sourceDeck===activeCardDeck):state.cards}
function selectPracticeDeck(id){
 if(id&&!state.cards.some(card=>card.sourceDeck===id))return false;
 activeCardDeck=id;current=0;flipped=false;
 renderCard();
 document.dispatchEvent(new CustomEvent('study-practice-scope-change'));
 return true;
}
function openPracticeDeck(id){
 if(!selectPracticeDeck(id))return false;
 go('cards');
 $('#library-browser').open=false;
 window.startAdaptive?.();
 $('#adaptive-practice').scrollIntoView({block:'start'});
 return true;
}
function cardText(tag,text){
 const node=document.createElement(tag);
 node.textContent=text;
 return node;
}
function renderFormattedCard(box,card){
 const formats=window.StudyCardFormats;
 const area=document.createElement('section');
 area.className='formatted-flashcard';
 area.append(cardText('small',formats.labels[card.format]),cardText('h3',card.question));
 if(flipped){
  area.append(cardText('p','Answer · '+card.answer));
  if(card.example)area.append(cardText('p',card.example));
  box.append(area);return;
 }
 function answer(value){
  flipped=true;
  $('#practice-feedback').textContent=value===undefined?'Answer revealed.':
   formats.matches(card.answer,value)?'Correct!':'Not quite. Review the answer below.';
  renderCard();
  $('#card-space .practice-rating button')?.focus();
 }
 if(card.format==='multiple-choice'){
  const choices=document.createElement('div');
  choices.className='card-answer-choices';
  for(const choice of formats.shuffle(card.choices)){
   const option=cardText('button',choice);
   option.type='button';option.onclick=()=>answer(choice);
   choices.append(option);
  }
  area.append(choices);
 }else{
  const form=document.createElement('form'),label=cardText('label','Fill in the blank'),input=document.createElement('input');
  input.required=true;input.maxLength=800;input.autocomplete='off';
  label.append(input);
  const hint=cardText('p',formats.answerHint(card.answer,{blank:true}));
  hint.className='muted';
  hint.id='classic-answer-hint';
  input.setAttribute('aria-describedby',hint.id);
  area.append(hint);
  const submit=cardText('button','Check answer');
  submit.className='primary';
  form.append(label,submit);
  form.onsubmit=event=>{event.preventDefault();if(input.value.trim())answer(input.value)};
  area.append(form);
 }
 const reveal=cardText('button','Show answer');
 reveal.type='button';reveal.className='text-button';reveal.onclick=()=>answer();
 area.append(reveal);box.append(area);
}
function renderCard(){
 window.updatePracticeSets?.();
 const cards=practiceCards(),box=$('#card-space');
 box.replaceChildren();
 shownCard=null;
 $('#delete-card').disabled=true;
 $('#card-controls').hidden=!cards.length;
 if(!cards.length){
  box.textContent='Choose a ready-made topic or make your own card to start practicing.';
  return;
 }
 const direction=cardDirection();
 const reverseCards=cards.filter(card=>!card.oneWay);
 const first=direction==='back'?reverseCards:cards;
 const total=first.length+(direction==='both'?reverseCards.length:0);
 if(!total){box.textContent='This set is practiced from question to answer. Choose Front to back.';$('#card-count').textContent='';return}
 current=((current%total)+total)%total;
 const reverse=direction==='back'||current>=first.length;
 const original=current<first.length?first[current]:reverseCards[current-first.length];
 shownCard=original;
 $('#delete-card').disabled=false;
 const card=window.StudyCardFormats.side(original,reverse,cards),formatted=card.format&&window.StudyCardFormats.tidy(card);
 if(formatted&&formatted.format!=='recall')renderFormattedCard(box,formatted);
 else{
  const button=document.createElement('button');button.className='flashcard';
  const label=cardText('small',flipped?'ANSWER · CLICK TO SEE PROMPT':
   reverse?'BACK TO FRONT · CLICK TO REVEAL ANSWER':'FRONT TO BACK · CLICK TO REVEAL ANSWER');
  const content=cardText('span',flipped?card.answer:card.question);
  button.append(label,content);button.onclick=()=>{flipped=!flipped;renderCard()};
  box.append(button);
  if(flipped&&card.solution)box.append(cardText('p',card.solution));
 }
 $('#card-count').textContent=(current+1)+' / '+total;
 if(flipped){
  const ratings=document.createElement('div');ratings.className='practice-rating';
  for(const text of ['Need more practice','Got it!']){
   const b=cardText('button',text);
   b.onclick=()=>{
    state.reviews=(state.reviews||0)+1;
    if(text==='Got it!')state.known=(state.known||0)+1;
    activity('cards');$('#practice-feedback').textContent=text==='Got it!'?'Nice work! Try this again tomorrow.':'Review your notes, then give this another try.';
    current++;flipped=false;renderCard();
   };
   ratings.append(b);
  }
  box.append(ratings);
 }
}
$('#card-direction').onchange=()=>{
 current=0;flipped=false;renderCard();
 document.dispatchEvent(new CustomEvent('study-practice-scope-change'));
};
const cardFormat=$('#card-format'),cardChoices=$('#card-choices');
function syncCardFormat(){
 const multiple=cardFormat.value==='multiple-choice';
 $('#card-choice-field').hidden=!multiple;
 cardChoices.disabled=!multiple;
 $('#question').placeholder=cardFormat.value==='fill-in-the-blank'?'e.g. The largest planet is ____.':'What do I need to remember?';
}
cardFormat.onchange=syncCardFormat;
syncCardFormat();
$('#card-form').onsubmit=e=>{
 e.preventDefault();
 const format=cardFormat.value;
 const card=window.StudyCardFormats.tidy({
  question:$('#question').value,answer:$('#answer').value,format,
  choices:cardChoices.value.split('|')
 });
 if(!card)return;
 if(card.format!==format){
  toast(format==='multiple-choice'?'Add two or three distinct incorrect choices, separated by |.':'Use ____ to mark the missing word or phrase.');
  return;
 }
 state.cards.push(card);activeCardDeck='';current=state.cards.length-1;flipped=false;
 save();renderCard();e.target.reset();syncCardFormat();
};
$('#next').onclick=()=>{current++;flipped=false;renderCard()};$('#previous').onclick=()=>{current--;flipped=false;renderCard()};$('#delete-card').onclick=()=>{if(!shownCard)return;state.cards=state.cards.filter(c=>c!==shownCard);save();flipped=false;renderCard()};renderTasks();renderCard();showTimer();

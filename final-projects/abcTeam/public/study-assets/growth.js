'use strict';
state.activity=state.activity||{};state.focusMinutes=state.focusMinutes||0;state.reviews=state.reviews||0;state.known=state.known||0;state.goal=state.goal||15;state.theme=state.theme||'grove';state.loadedSets=state.loadedSets||[];
function dayKey(d=new Date()){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function activity(kind,amount=1){const key=dayKey();state.activity[key]=state.activity[key]||{minutes:0,cards:0,questions:0};state.activity[key][kind]+=amount;save();renderProgress()}
function renderProgress(){let streak=0,d=new Date();if(!state.activity[dayKey(d)])d.setDate(d.getDate()-1);while(state.activity[dayKey(d)]){streak++;d.setDate(d.getDate()-1)}const today=state.activity[dayKey()]||{minutes:0,cards:0,questions:0};const complete=today.minutes>=state.goal||today.cards>=3;$('#daily-title').textContent=complete?'Today’s small win is yours. ✳':'Your small win: '+state.goal+' focused minutes.';$('#daily-status').textContent=complete?'Nice work. Come back tomorrow for another small step.':'Today: '+today.minutes+' / '+state.goal+' focus minutes, or '+today.cards+' / 3 flashcard reviews.';$('#daily-start').textContent='Start '+state.goal+' minutes ↗';const stats=$('#personal-stats');stats.replaceChildren();for(const text of [streak+' day study streak',state.focusMinutes+' focused minutes · '+state.sessions+' completed sessions',state.reviews+' flashcard reviews · '+state.known+' marked “Got it”',Object.values(state.activity).reduce((n,a)=>n+a.questions,0)+' correct topic checks']){const p=document.createElement('p');p.textContent=text;stats.append(p)}}
$('#daily-start').onclick=()=>{go('dashboard');$('[data-mode="25"]').click();duration=state.goal;remaining=duration*60;$('#minutes').value=duration;showTimer();$('#focus').scrollIntoView({behavior:'smooth',block:'center'});if(!running)$('#start').click()};
$('#theme').value=state.theme;document.body.dataset.theme=state.theme;$('#theme').onchange=e=>{state.theme=e.target.value;document.body.dataset.theme=state.theme;save()};$('#goal').value=state.goal;$('#goal').onchange=e=>{state.goal=Number(e.target.value);save();renderProgress()};
$('#focus-mode').onclick=()=>{const active=document.body.classList.toggle('focus-only');$('#focus-mode').textContent=active?'Exit distraction-free mode':'Enter distraction-free mode';if(active)$('#focus').scrollIntoView({block:'start'})};
let musicURL;
$('#music-file').onchange=e=>{const file=e.target.files[0];if(!file)return;if(musicURL)URL.revokeObjectURL(musicURL);musicURL=URL.createObjectURL(file);$('#music').src=musicURL;$('#music').hidden=false};$('#music').onplay=()=>{window.stopYouTube?.();window.stopChill?.()};
function listTopics(){
 const query=$('#topic-search').value.trim().toLowerCase();
 const preferred=lesson=>(window.studyProfile?.subjects||[]).some(subject=>
  subject!=='Other'&&(lesson.title+' '+lesson.subject).toLowerCase().includes(subject.toLowerCase()));
 const starter=LESSONS.filter(lesson=>(lesson.title+' '+lesson.subject).toLowerCase().includes(query))
  .sort((a,b)=>Number(preferred(b))-Number(preferred(a)));
 const saved=(state.topicGuides||[]).slice().reverse().filter(guide=>guide.title.toLowerCase().includes(query));
 const box=$('#topic-list');
 box.replaceChildren();
 function addTopic(title,subtitle,open){
  const button=document.createElement('button');
  button.type='button';button.className='topic-button';
  const name=document.createElement('strong'),description=document.createElement('small');
  name.textContent=title;description.textContent=subtitle;
  button.append(name,description);button.onclick=open;box.append(button);
 }
 for(const guide of saved)addTopic(guide.title,'Saved guide',()=>window.studyMaterials?.openGuide(guide.id));
 for(const lesson of starter)addTopic(lesson.title,lesson.subject+(preferred(lesson)?' · FOR YOU':''),()=>openLesson(lesson));
 if(!saved.length&&!starter.length){
  const empty=document.createElement('p');
  empty.textContent='No matching topic guides.';
  box.append(empty);
 }
}
window.refreshStudyTopics=listTopics;
function openLesson(l){const box=$('#lesson');box.hidden=false;box.replaceChildren();function el(tag,text,parent=box){const node=document.createElement(tag);node.textContent=text;parent.append(node);return node}el('h2',l.title);el('p',l.explain);const simple=el('button','Explain it more simply');simple.className='add-button';const simpler=el('p',l.simple);simpler.hidden=true;simple.onclick=()=>{simpler.hidden=!simpler.hidden;simple.textContent=simpler.hidden?'Explain it more simply':'Hide simpler explanation'};el('h3','Walk through an example');const steps=el('ol','');l.steps.forEach(s=>el('li',s,steps));el('h3','Check your understanding');el('p',l.question);const result=el('p','');result.setAttribute('role','status');const choices=el('div','');choices.className='answer-options';let answered=false;for(const [i,c]of l.choices.entries()){const button=el('button',c,choices);button.onclick=()=>{result.textContent=(i===l.correct?'You’ve got it! ':'Not quite—try the example again. ')+l.why;if(i===l.correct&&!answered){answered=true;activity('questions');toast('One more thing you understand. Keep growing!')}}}const deck=el('button',state.loadedSets.includes(l.id)?'Study these flashcards ↗':'Add ready-made flashcards ↗');deck.className='primary';deck.onclick=()=>{if(!state.loadedSets.includes(l.id)){state.cards.push(...l.cards.map(([question,answer])=>({question,answer})));state.loadedSets.push(l.id);save()}activeCardDeck='';current=Math.max(0,state.cards.findIndex(c=>c.question===l.cards[0][0]));flipped=false;renderCard();go('cards')};if(l.source){const p=el('p','Reference: ');const a=el('a','OpenStax textbook',p);a.href=l.source;a.target='_blank';a.rel='noopener noreferrer'}else el('p','Built-in worked example. Substitute your answer to check it; compare methods with your teacher’s notes.').className='muted';box.scrollIntoView({behavior:'smooth',block:'start'})}
$('#topic-search').oninput=listTopics;listTopics();renderProgress();

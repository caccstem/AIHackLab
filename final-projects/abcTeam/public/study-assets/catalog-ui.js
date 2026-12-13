'use strict';
(()=>{
const el=s=>document.querySelector(s),size=12;let page=0;
const aliases={'Chinese':'chinese mandarin 中文 汉语 漢語 拼音 简体 簡體 繁体 繁體 pinyin simplified traditional','Math':'math mathematics','Biology':'biology life science','Science':'science chemistry physics earth astronomy','ELA':'ela english language arts literature reading writing grammar','History':'history social studies world american us','Computer science':'computer science computing coding programming','Geography':'geography social studies','Study skills':'study skills learning'};
function matching(){const words=el('#deck-search').value.trim().toLowerCase().split(/\s+/).filter(Boolean),subject=el('#deck-subject').value,level=el('#deck-level').value;return TOPIC_DECKS.filter(deck=>(!subject||deck.subject===subject||(subject==='Science'&&deck.subject==='Biology'))&&(!level||deck.level===level)&&words.every(word=>(deck.title+' '+(aliases[deck.subject]||deck.subject)+' '+deck.cards.map(c=>c.question+' '+c.answer).join(' ')).toLowerCase().includes(word)))}
function make(tag,text,parent){const n=document.createElement(tag);if(text)n.textContent=text;if(parent)parent.append(n);return n}
function countInDeck(deck){return deck.cards.filter(card=>state.cards.some(c=>c.sourceDeck===deck.id&&c.question===card.question)).length}
function addDeck(deck){let added=0;for(const card of deck.cards)if(!state.cards.some(c=>c.sourceDeck===deck.id&&c.question===card.question)){state.cards.push({...card,sourceDeck:deck.id});added++}save();selectPracticeDeck(deck.id);render();el('#library-browser').open=false;if(window.startAdaptive){window.startAdaptive();el('#adaptive-practice').scrollIntoView({behavior:'smooth',block:'center'})}else el('#card-space').scrollIntoView({behavior:'smooth',block:'center'});toast(added?'Added '+added+' cards. Let’s practice!':'Your topic deck is ready to practice.')}
function preview(deck){const box=el('#deck-preview');box.hidden=false;box.replaceChildren();make('h3',deck.title,box);make('p',deck.subject+' · '+deck.level+' · '+deck.cards.length+' starter cards',box).className='muted';for(const card of deck.cards){const detail=make('details','',box);make('summary',card.question,detail);make('p',card.answer,detail)}const add=make('button','Add & practice this topic ↗',box);add.className='primary';add.type='button';add.onclick=()=>addDeck(deck);const close=make('button','Close preview',box);close.className='text-button';close.type='button';close.onclick=()=>box.hidden=true;box.scrollIntoView({behavior:'smooth',block:'nearest'})}
function render(){const decks=matching();page=Math.max(0,Math.min(page,Math.max(0,Math.ceil(decks.length/size)-1)));const start=page*size,shown=decks.slice(start,start+size),box=el('#deck-results');box.replaceChildren();el('#deck-results-count').textContent=decks.length?decks.length+' topics found · '+decks.reduce((n,d)=>n+d.cards.length,0)+' ready-made cards':'No matching topic yet. Try a broader search or create your own card.';for(const deck of shown){const tile=make('article','',box);tile.className='deck-tile';make('small',deck.subject+' · '+deck.level,tile);make('h3',deck.title,tile);const count=countInDeck(deck);make('p',deck.cards.length+' cards'+(count?' · '+count+' already in your set':''),tile).className='muted';const controls=make('div','',tile);const view=make('button','Preview',controls);view.type='button';view.onclick=()=>preview(deck);const add=make('button',count===deck.cards.length?'Practice ↗':'Add & practice ↗',controls);add.type='button';add.onclick=()=>addDeck(deck)}el('#deck-page').textContent=decks.length?'Page '+(page+1)+' of '+Math.ceil(decks.length/size):'';el('#deck-previous').disabled=page===0;el('#deck-next').disabled=start+size>=decks.length;}
function deckTitle(id){
 return TOPIC_DECKS.find(deck=>deck.id===id)?.title||
  state.generatedStudy?.find(set=>set.id===id)?.title||
  state.cards.find(card=>card.sourceDeck===id)?.sourceTitle||'Saved topic';
}
const openSets=new Set();
let savedCardArray,savedCount=0,savedTitles='',latestGenerated='';
function savedGroups(){
 const groups=new Map();
 for(const card of state.cards){
  const id=card.sourceDeck||'';
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(card);
 }
 return [...groups].reverse().sort(([a],[b])=>Number(!!b)-Number(!!a)).map(([id,cards])=>({id,cards,title:id?deckTitle(id):'My custom cards'}));
}
document.querySelector('#create-flashcard-set')?.addEventListener('click',()=>window.studyMaterials.openEditor('cards'));
function renderSavedFlashcards(){
 const box=el('#saved-flashcard-sets');
 const titles=JSON.stringify(state.cards.map(card=>card.sourceTitle||''));
 if(state.cards===savedCardArray&&state.cards.length===savedCount&&titles===savedTitles)return;
 savedCardArray=state.cards;savedCount=state.cards.length;savedTitles=titles;
 box.replaceChildren();
 const groups=savedGroups();
 if(!groups.length){make('p','Generate a set or add cards to see them here.',box);return}
 const newest=groups[0]?.id||'';
 if(newest&&newest!==latestGenerated)openSets.add(newest);
 latestGenerated=newest;
 for(const group of groups){
  const detail=make('details','',box);
  detail.className='saved-flashcard-set';
  detail.open=openSets.has(group.id);
  const summary=make('summary','',detail);
  make('strong',group.title,summary);
  make('span',(group.cards.every(card=>card.materialKind==='problems')?'Practice problems · ':'')+group.cards.length+' '+(group.cards.length===1?'card':'cards'),summary);
  let loaded=false;
  const showCards=()=>{
   if(loaded)return;
   loaded=true;
   if(group.id){
    const practice=make('button','Practice this set',detail);
    practice.type='button';practice.onclick=()=>openPracticeDeck(group.id);
   }
   const kind=group.cards.every(card=>card.materialKind==='problems')?'problems':'cards';
   const share=make('button','Share',detail);
   share.type='button';
   share.onclick=()=>window.studyMaterials?.share({kind,title:group.title,cards:group.cards});
   if(group.id&&group.cards.some(card=>card.sourceTitle)){
    const rename=make('button','Rename',detail);
    rename.type='button';
    rename.onclick=()=>{
     const title=window.prompt('Rename this set',group.title)?.trim().slice(0,60);
     if(!title)return;
     for(const card of group.cards)card.sourceTitle=title;
     save();window.updatePracticeSets();
    };
   }
   const list=make('ul','',detail);
   let cursor=0,more;
   const next=()=>{
    const end=Math.min(group.cards.length,cursor+12);
    for(;cursor<end;cursor++){
     const card=group.cards[cursor],item=make('li','',list);
     const preview=make('details','',item);
     make('summary',card.question,preview);
     make('p',card.answer,preview);
     if(card.example)make('p',card.example,preview);
     if(card.solution)make('p',card.solution,preview);
    }
    if(more)more.hidden=cursor>=group.cards.length;
   };
   next();
   if(cursor<group.cards.length){
    more=make('button','Show more cards',detail);more.type='button';more.onclick=next;
   }
  };
  if(detail.open)showCards();
  detail.ontoggle=()=>{
   if(detail.open){openSets.add(group.id);showCards()}else openSets.delete(group.id);
  };
 }
}
window.updatePracticeSets=()=>{
 const select=el('#practice-set'),ids=savedGroups().filter(group=>group.id).map(group=>group.id);
 if(activeCardDeck&&!ids.includes(activeCardDeck))ids.push(activeCardDeck);
 select.replaceChildren();
 const all=make('option','All my cards ('+state.cards.length+')',select);
 all.value='';
 for(const id of ids){
  const count=state.cards.filter(card=>card.sourceDeck===id).length;
  const option=make('option',deckTitle(id)+' ('+count+')',select);
  option.value=id;
 }
 select.value=activeCardDeck;
 const title=activeCardDeck?deckTitle(activeCardDeck):'All my cards',count=practiceCards().length;
 el('#practice-heading').textContent=activeCardDeck?'Practice · '+title:'Practice flashcards';
 el('#practice-current-deck').textContent=title+' · '+count+' '+(count===1?'card':'cards');
 renderSavedFlashcards();
};
el('#practice-set').onchange=event=>selectPracticeDeck(event.target.value);
for(const selector of ['#deck-search','#deck-subject','#deck-level'])el(selector).addEventListener(selector==='#deck-search'?'input':'change',()=>{page=0;el('#deck-preview').hidden=true;render()});
el('#deck-previous').onclick=()=>{page--;render()};el('#deck-next').onclick=()=>{page++;render()};el('#open-custom-cards').onclick=()=>{el('#custom-card-editor').open=true;el('#question').focus();el('#custom-card-editor').scrollIntoView({behavior:'smooth',block:'center'})};render();window.updatePracticeSets();
})();

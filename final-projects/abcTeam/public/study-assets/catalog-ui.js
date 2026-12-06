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
window.updatePracticeSets=()=>{
 const select=el('#practice-set'),ids=[...new Set(state.cards.map(c=>c.sourceDeck).filter(Boolean))];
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
};
el('#practice-set').onchange=event=>selectPracticeDeck(event.target.value);
for(const selector of ['#deck-search','#deck-subject','#deck-level'])el(selector).addEventListener(selector==='#deck-search'?'input':'change',()=>{page=0;el('#deck-preview').hidden=true;render()});
el('#deck-previous').onclick=()=>{page--;render()};el('#deck-next').onclick=()=>{page++;render()};el('#open-custom-cards').onclick=()=>{el('#custom-card-editor').open=true;el('#question').focus();el('#custom-card-editor').scrollIntoView({behavior:'smooth',block:'center'})};render();window.updatePracticeSets();
})();

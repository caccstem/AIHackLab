import React,{useState,useEffect,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {recipes,questionRecipes,stationRecipes,creativeTabs,browseSections,itemName,texture,version,creativeName,orderedSections} from './data';
import type {Lang} from './data';
import {matches,consume,collectMatching,transfer,distribute,stackLimit,stash,normalize,armorPoints,CONFIG} from './engine';
import type {Cell,Recipe} from './engine';
import {resolve,reviewEligible,reviewSession,REVIEW_LENGTH,parseSaved} from './progression';
import type {Saved,Mode,ReviewAnswer} from './progression';
import {recipeWeight,weightedPick,searchHints,VOCABULARY} from './preferences';
import {specialResult} from './special';
import {freshGame,resolveGame,foodData,storeReward,eatReward,eatStored,canEat,eatReason} from './game';
import './style.css';
const ids=questionRecipes.map(r=>r.id), byId=new Map(recipes.map(r=>[r.id,r]));
// Icon stacks supplied by CreativeModeTabs in the Java 26.3 client.
const categoryIcons:Record<string,string>={
 building_blocks:'bricks',colored_blocks:'cyan_wool',natural_blocks:'grass_block',
 functional_blocks:'oak_sign',redstone_blocks:'redstone',tools_and_utilities:'diamond_pickaxe',
 combat:'netherite_sword',food_and_drinks:'golden_apple',ingredients:'iron_ingot',spawn_eggs:'creeper_spawn_egg',
};
const categories=creativeTabs.filter(({id})=>Object.hasOwn(categoryIcons,id));
function groupExtras<T>(sections:{id:string,items:T[]}[],itemId:(item:T)=>string){
 const extras=new Map<string,T[]>();
 for(const item of sections.find(section=>section.id==='unlisted')?.items??[]){
  const base=itemId(item).split('#')[0];
  const related=base==='written_book'?'writable_book':base.endsWith('_map')?'map':base;
  const category=categories.find(tab=>tab.items.some(id=>id.split('#')[0]===related))?.id??'ingredients';
  const group=extras.get(category);
  if(group)group.push(item);
  else extras.set(category,[item]);
 }
 return categories.map(({id})=>({
  id,items:[...(sections.find(section=>section.id===id)?.items??[]),...(extras.get(id)??[])],
 }));
}
const bookItemId=(r:Recipe|typeof stationRecipes[number])=>'station' in r?r.resultIcon:r.output;
const bookSections=groupExtras(orderedSections([...recipes,...stationRecipes],bookItemId),bookItemId);
const inventorySections=groupExtras(browseSections,id=>id);
const defaultCategory=categories[0].id;

const KEY='crafting-fieldnotes-v1';
const LEARN_RECIPE_KEY='crafting-fieldnotes-learn-recipe';
const HOTKEYS_KEY='crafting-fieldnotes-hotkeys';
const defaultHotkeys=Array.from({length:9},(_,index)=>String(index+1));
function loadHotkeys():string[]{
 try{
  const keys=JSON.parse(localStorage.getItem(HOTKEYS_KEY)??'null');
  if(Array.isArray(keys)&&keys.length===9&&new Set(keys).size===9&&keys.every(key=>typeof key==='string'&&/^\S$/u.test(key)))return keys;
 }catch{}
 return defaultHotkeys;
}
function initialLearnRecipe(){
 try{
  const id=localStorage.getItem(LEARN_RECIPE_KEY);
  const recipe=questionRecipes.find(r=>r.id===id);
  if(recipe)return recipe;
 }catch{
  // Storage may be unavailable for local files or private browsing.
 }
 return weightedPick(questionRecipes,r=>recipeWeight(r.output))!;
}
function load(){try{return parseSaved(localStorage.getItem(KEY));}catch{return parseSaved(null);}}
function Icon({id,large=false}:{id:string,large?:boolean}){const src=texture(id),[failed,setFailed]=useState('');if(!src||failed===src)return <span className={large?'item-fallback large':'item-fallback'} title={'Verified inventory icon unavailable: '+id.split('#')[0]} aria-hidden="true">{id.split('#')[0].slice(0,2).toUpperCase()}<small>?</small></span>;return <img className={large?'item large':'item'} width="64" height="64" src={src} alt="" draggable={false} onError={()=>setFailed(src)}/>;}
function CategoryPicker({label,value,onChange,lang}:{label:string,value:string,onChange:(id:string)=>void,lang:Lang}){
 return <div className="category-picker" role="group" aria-label={label}>
  {categories.map(({id})=><button key={id} type="button" data-category={id}
   aria-label={creativeName(id,lang)} title={creativeName(id,lang)}
   aria-pressed={value===id} onClick={()=>onChange(id)}><Icon id={categoryIcons[id]}/></button>)}
 </div>;
}
function App(){
 const [bookLimit,setBookLimit]=useState(36);
 const [bookCategory,setBookCategory]=useState(defaultCategory),[inventoryCategory,setInventoryCategory]=useState(defaultCategory);
 const [bookQuery,setBookQuery]=useState('');
 const [saved,setSaved]=useState<Saved>(load),[mode,setMode]=useState<Mode>('learn'),[page,setPage]=useState('trainer');
 const [current,setCurrent]=useState(initialLearnRecipe),[grid,setGrid]=useState<Cell[]>(Array(9).fill(null)),[inventory,setInventory]=useState<Cell[]>([]),[held,setHeld]=useState<Cell>(null);
 const [score,setScore]=useState(0),[answered,setAnswered]=useState(false),[feedback,setFeedback]=useState('Arrange the ingredients, then check your recipe.'),[status,setStatus]=useState('neutral');
 const [game,setGame]=useState(()=>freshGame('initial')),[supplies,setSupplies]=useState<Record<string,number>>({}),[query,setQuery]=useState(''),[reference,setReference]=useState<Recipe|null>(null),[help,setHelp]=useState(false),[round,setRound]=useState(1),[reviewIds,setReviewIds]=useState<string[]>([]),[retrying,setRetrying]=useState(false),[finished,setFinished]=useState(false),[storageError,setStorageError]=useState(false);
 const [settings,setSettings]=useState(false),[bindingSlot,setBindingSlot]=useState<number|null>(null);
 const [hotkeys,setHotkeys]=useState(loadHotkeys);
 const hoveredGrid=useRef<number|null>(null);
 function closeSettings(){setSettings(false);setBindingSlot(null);}
 useEffect(()=>{
  try{localStorage.setItem(HOTKEYS_KEY,JSON.stringify(hotkeys));}catch{setStorageError(true);}
 },[hotkeys]);
 function rebind(event:React.KeyboardEvent,slot:number){
  if(bindingSlot!==slot||event.ctrlKey||event.metaKey||event.altKey||!/^\S$/u.test(event.key))return;
  event.preventDefault();
  const key=event.key.toLowerCase();
  setHotkeys(keys=>{
   const previous=keys[slot];
   return keys.map((value,index)=>index===slot?key:value===key?previous:value);
  });
  setBindingSlot(null);
 }
 const drag=useRef<{zone:'grid'|'inventory',index:number,indices:number[],right:boolean,x:number,y:number,moved:boolean,hadHeld:boolean}|null>(null);
 const lastPickup=useRef<{zone:'grid'|'inventory',index:number,id:string,time:number}|null>(null);
 const savedRef=useRef(saved);savedRef.current=saved;
 const resolvedRef=useRef(false),cursorRef=useRef<HTMLDivElement>(null),pointer=useRef({x:0,y:0});
 function commit(value:Saved){savedRef.current=value;setSaved(value);}
 const survival=game.survival;
 const questionRef=useRef(''),gameIdRef=useRef('initial'),sequenceRef=useRef(0);
 const advanceTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const lang=saved.language,hard=saved.difficulty==='hard',gameOver=mode==='game'&&survival.health<=0;
 const [reviewAnswers,setReviewAnswers]=useState<ReviewAnswer[]>([]);
 const [selectedReviewQuestion,setSelectedReviewQuestion]=useState<number|null>(null);
 const flaggedIds=reviewEligible(saved,ids).filter(id=>saved.progress[id].totalMistakes>0)
  .sort((a,b)=>(saved.progress[b].lastMistakeAt??'').localeCompare(saved.progress[a].lastMistakeAt??''));
 const eligible=reviewEligible(saved,ids).length;
 const reviewWaiting=mode==='review'&&(!reviewIds.length||finished);
 const progress=saved.progress[current.id];
 function cancelAdvance(){if(advanceTimer.current!==null){clearTimeout(advanceTimer.current);advanceTimer.current=null;}}
 useEffect(()=>cancelAdvance,[]);
 useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(saved));}catch{setStorageError(true);}},[saved]);
 useEffect(()=>{
  if(mode!=='learn')return;
  try{localStorage.setItem(LEARN_RECIPE_KEY,current.id);}catch{setStorageError(true);}
 },[mode,current.id]);
 useEffect(()=>{
  if(mode!=='game')return;
  const warn=(event:BeforeUnloadEvent)=>{
   event.preventDefault();
   event.returnValue=true;
  };
  window.addEventListener('beforeunload',warn);
  return ()=>window.removeEventListener('beforeunload',warn);
 },[mode]);
 function supply(r:Recipe,difficulty=saved.difficulty){hoveredGrid.current=null;lastPickup.current=null;setGrid(Array(9).fill(null));setHeld(null);setInventory(difficulty==='easy'?stash([],r.ingredients.map(i=>({id:i.alternatives[0],n:i.quantity}))):[]);setQuery('');}
 useEffect(()=>{supply(current);},[]);
 useEffect(()=>{
  if(!reference&&!help&&!settings)return;
  const previous=document.activeElement as HTMLElement|null;
  const modal=document.querySelector<HTMLElement>('[role="dialog"]');
  const focusable=()=>Array.from(modal?.querySelectorAll<HTMLElement>('button:not(:disabled), a, input, select, summary, [tabindex="0"]')||[]);
  focusable()[0]?.focus();
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){setReference(null);setHelp(false);closeSettings();}if(e.key==='Tab'){const list=focusable(),first=list[0],last=list.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}};
  document.addEventListener('keydown',key);const old=document.body.style.overflow;document.body.style.overflow='hidden';
  return ()=>{document.removeEventListener('keydown',key);document.body.style.overflow=old;previous?.focus();};
 },[reference,help,settings]);
 function choose(m:Mode,count:number){
  const pool=questionRecipes.filter(r=>r.id!==current.id&&(m!=='game'||r.difficulty<=Math.min(3,1+Math.floor(count/300))));
  return weightedPick(pool,r=>m==='learn'?recipeWeight(r.output):1)!;
 }
 function assign(r:Recipe,m:Mode){
  if(m==='game')questionRef.current=gameIdRef.current+':'+(++sequenceRef.current);
  resolvedRef.current=false;
  setCurrent(r);setAnswered(false);setRetrying(false);setReference(null);
  supply(r);setStatus('neutral');setFeedback('Arrange the ingredients, then check your recipe.');
 }
 function snapshot(){
  return {current,grid,inventory,held,score,answered,feedback,status,query,reference,
   round,reviewIds,reviewAnswers,retrying,finished,resolved:resolvedRef.current};
 }
 const paused=useRef<Partial<Record<Mode,ReturnType<typeof snapshot>>>>({});
 function switchMode(target:Mode){
  setPage('trainer');
  if(target===mode)return;

  hoveredGrid.current=null;lastPickup.current=null;
  paused.current[mode]=snapshot();
  const previous=paused.current[target];
  if(!previous){begin(target);return;}

  cancelAdvance();
  drag.current=null;
  setMode(target);
  setCurrent(previous.current);setGrid(previous.grid);setInventory(previous.inventory);setHeld(previous.held);
  setScore(previous.score);setAnswered(previous.answered);setFeedback(previous.feedback);setStatus(previous.status);
  setQuery(previous.query);setReference(previous.reference);setRound(previous.round);setReviewIds(previous.reviewIds);setReviewAnswers(previous.reviewAnswers);
  setRetrying(previous.retrying);setFinished(previous.finished);resolvedRef.current=previous.resolved;
 }
 // A successful answer's pending transition resumes in its own mode.
 useEffect(()=>{
  if((status==='valid'||(mode==='review'&&answered&&status==='wrong'))&&advanceTimer.current===null)advance();
 },[mode]);
 function begin(m:Mode=mode){
  cancelAdvance();drag.current=null;setQuery('');
  resolvedRef.current=false;
  setPage('trainer');setMode(m);setScore(0);setRound(1);setFinished(false);setReference(null);setHeld(null);
  if(m==='game'){
   gameIdRef.current=globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
   sequenceRef.current=0;setGame(freshGame(gameIdRef.current));setSupplies({});
  }
  setReviewIds([]);setReviewAnswers([]);
  if(m==='review')setStatus('neutral');
  else assign(choose(m,0),m);
 }
 function startReview(){
  const queue=reviewSession(savedRef.current,ids);
  if(!queue.length)return;
  setReviewIds(queue);setReviewAnswers([]);setSelectedReviewQuestion(null);setFinished(false);setScore(0);setRound(1);
  assign(byId.get(queue[0])!,'review');
 }
 function next(points=score){
  if(!resolvedRef.current)return;
  cancelAdvance();setReference(null);
  if(mode==='review'&&round>=reviewIds.length){resolvedRef.current=false;setFinished(true);setHeld(null);return;}
  assign(mode==='review'?byId.get(reviewIds[round])!:choose(mode,points),mode);
  setRound(round+1);
 }
 function advance(points=score){advanceTimer.current=setTimeout(()=>next(points),850);}
 function clear(){lastPickup.current=null;setInventory(old=>stash(old,[...grid,held]));setGrid(Array(9).fill(null));setHeld(null);}
 function submit(action:'check'|'skip'|'reveal'='check'){
  if(resolvedRef.current||answered||gameOver||finished||reviewWaiting)return;
  resolvedRef.current=true;
  const solution=action==='reveal';
  const correct=action==='check'&&matches(grid,current);
  setAnswered(true);
  let updated=resolve(savedRef.current,current.id,mode,correct);
  if(mode==='review'){
   const answers=[...reviewAnswers,{id:current.id,correct,grid:action==='check'?grid:undefined}];
   setReviewAnswers(answers);
   if(answers.length===REVIEW_LENGTH){
    updated={...updated,reviewSessions:[...updated.reviewSessions,{completedAt:new Date().toISOString(),answers}]};
   }
  }
  commit(updated);
  const result=correct?specialResult(grid,current):{id:current.output,n:current.count};
  if(mode==='game'){
   const questionId=questionRef.current;
   setGame(g=>resolveGame(g,questionId,correct,solution,result));
  }
  setStatus(correct?'valid':'wrong');
  if(correct){
   setGrid(consume(grid,current));
   const points=score+(mode==='game'?100:mode==='review'?1:0);
   setScore(points);
   if(mode==='game'&&['iron_helmet','iron_chestplate','iron_leggings','iron_boots'].includes(result.id))
    setSupplies(a=>({...a,[result.id]:(a[result.id]||0)+result.n}));
   setFeedback(mode==='game'?'Correct! +100 points.':'Correct!');
   advance(points);
  }else{
   setFeedback(solution?'Answer revealed. Saved for review.':'Incorrect. Saved for review.');
   if(mode==='review'){
    setPage('trainer');
    advance();
   }else if(mode==='learn'||solution)setReference(current);
  }
 }
 function retry(){
  supply(current);setPage('trainer');setReference(null);setRetrying(true);setStatus('neutral');setFeedback('Try the recipe again.');
 }
 function checkRetry(){
  if(advanceTimer.current!==null)return;
  const correct=matches(grid,current);
  setStatus(correct?'valid':'wrong');
  setFeedback(correct?'Correct!':'Incorrect. Try again.');
  if(correct){setGrid(consume(grid,current));advance();}
 }
 function interact(zone:'grid'|'inventory',i:number,right=false){if(gameOver||finished||advanceTimer.current!==null)return;const result=transfer(zone==='grid'?grid:inventory,i,held,right);if(zone==='grid')setGrid(result.cells);else setInventory(result.cells);setHeld(result.held);}
 function pointerDown(e:React.PointerEvent,zone:'grid'|'inventory',i:number){pointer.current={x:e.clientX,y:e.clientY};if(![0,2].includes(e.button)||gameOver||finished||advanceTimer.current!==null)return;e.preventDefault();drag.current={zone,index:i,indices:[i],right:e.button===2,x:e.clientX,y:e.clientY,moved:false,hadHeld:!!held};if(!held)interact(zone,i,e.button===2);}
 function pointerMove(e:React.PointerEvent){pointer.current={x:e.clientX,y:e.clientY};if(cursorRef.current){cursorRef.current.style.left=e.clientX+14+'px';cursorRef.current.style.top=e.clientY+14+'px';}const d=drag.current;if(!d)return;if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>5)d.moved=true;const el=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-zone]');if(el?.dataset.zone==='grid'&&d.hadHeld&&held){if(d.zone!=='grid'){d.zone='grid';d.indices=[];}const i=Number(el.dataset.index);if(!d.indices.includes(i))d.indices.push(i);el.classList.add('drag-selected');}}
 function pointerUp(e:React.PointerEvent){
  const d=drag.current;
  drag.current=null;
  document.querySelectorAll('.drag-selected').forEach(el=>el.classList.remove('drag-selected'));
  if(!d)return;
  const previous=lastPickup.current;
  lastPickup.current=null;
  if(gameOver||finished||advanceTimer.current!==null)return;
  if(!d.moved&&!d.right&&e.button===0&&e.pointerType!=='touch'&&held){
   if(d.hadHeld&&previous?.zone===d.zone&&previous.index===d.index&&
      previous.id===held.id&&e.timeStamp-previous.time<=250){
    const result=collectMatching(grid,held);
    const stored=collectMatching(inventory,result.held);
    setGrid(result.cells);setInventory(stored.cells);setHeld(stored.held);
    return;
   }
   if(!d.hadHeld)lastPickup.current={zone:d.zone,index:d.index,id:held.id,time:e.timeStamp};
  }
  if(d.hadHeld){
   if(d.moved&&d.zone==='grid'){
    const result=distribute(grid,d.indices,held,d.right);
    setGrid(result.cells);setHeld(result.held);
   }else if(!d.moved)interact(d.zone,d.index,d.right);
  }else if(d.moved){
   const el=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-zone]');
   if(el&&(el.dataset.zone!==d.zone||Number(el.dataset.index)!==d.index))
    interact(el.dataset.zone as 'grid'|'inventory',Number(el.dataset.index),d.right);
  }
 }

 useEffect(()=>{
  function moveStack(event:KeyboardEvent){
   const target=hoveredGrid.current;
   if(target===null||page!=='trainer'||settings||help||reference||reviewWaiting||gameOver||
      advanceTimer.current!==null||drag.current||event.defaultPrevented||event.repeat||
      event.ctrlKey||event.metaKey||event.altKey||
      (event.target instanceof HTMLElement&&event.target.closest('input, textarea, select, [contenteditable]')))return;
   const source=hotkeys.indexOf(event.key.toLowerCase());
   if(source<0||!inventory[source])return;
   event.preventDefault();
   lastPickup.current=null;
   const nextGrid=[...grid],nextInventory=[...inventory];
   [nextGrid[target],nextInventory[source]]=[nextInventory[source],nextGrid[target]];
   setGrid(nextGrid);setInventory(nextInventory);
  }
  window.addEventListener('keydown',moveStack);
  return ()=>window.removeEventListener('keydown',moveStack);
 },[page,settings,help,reference,reviewWaiting,gameOver,hotkeys,inventory,grid]);
 function slot(s:Cell,i:number,zone:'grid'|'inventory'){return <button key={i} className={`slot ${s?'filled':''}`} data-zone={zone} data-index={i} aria-label={`${zone} slot ${i+1}: ${s?itemName(s.id,lang)+' × '+s.n:'empty'}`} title={s?itemName(s.id,lang)+' × '+s.n:'Empty slot'} onContextMenu={e=>e.preventDefault()} onPointerDown={e=>pointerDown(e,zone,i)} onPointerEnter={()=>{if(zone==='grid')hoveredGrid.current=i;}} onPointerLeave={()=>{if(zone==='grid'&&hoveredGrid.current===i)hoveredGrid.current=null;}} onKeyDown={e=>{if(!e.shiftKey&&(e.key==='Enter'||e.key===' ')){e.preventDefault();lastPickup.current=null;interact(zone,i);}}}>{s&&<><Icon id={s.id}/>{s.n>1&&<b className="qty">{s.n}</b>}</>}</button>;}
 function referenceView(r:Recipe){const counts=r.ingredients.map(i=>`${i.quantity>1?i.quantity+' × ':''}${itemName(i.alternatives[0],lang)}${i.alternatives.length>1?' (alternatives accepted)':''}`);return <><div className="recipe-preview"><div className="mini-grid">{Array.from({length:9},(_,i)=>{const a=r.pattern[Math.floor(i/3)]?.[i%3];return <span key={i} title={a?.map(id=>itemName(id,lang)).join(' / ')}>{a&&<Icon id={a[0]}/>}</span>;})}</div></div><p>{r.shapeless?'Shapeless: place the ingredients in any separate slots.':'Shaped: valid offsets and horizontal mirrors are accepted.'}</p><p className="ingredient-list">{counts.join(' · ')}</p>{mode==='learn'&&searchHints(r.output,lang).length>0&&<p className="search-hints"><b>Search-crafting hints:</b> {searchHints(r.output,lang).map(h=><code key={h}>{h}</code>)}</p>}{r.note&&<p>{r.note}</p>}{r.ingredients.some(i=>i.alternatives.length>1)&&<details><summary>Accepted ingredient alternatives</summary>{r.ingredients.filter(i=>i.alternatives.length>1).map((i,n)=><p key={n}>{i.alternatives.map(id=>itemName(id,lang)).join(' / ')}</p>)}</details>}</>;}
 function visibleSections<T>(sections:{id:string,items:T[]}[],matchesSearch:(item:T)=>boolean,limit:number,category:string){
  let remaining=limit,total=0;
  const groups=sections.flatMap(section=>{
   if(section.id!==category)return [];
   const filtered=section.items.filter(matchesSearch);
   total+=filtered.length;
   const visible=filtered.slice(0,remaining);
   remaining-=visible.length;
   return visible.length?[{id:section.id,items:visible}]:[];
  });
  return {groups,total};
 }
 const bookTerm=normalize(bookQuery),inventoryTerm=normalize(query);
 const nameMatches=(id:string,term:string)=>normalize(itemName(id,lang)).includes(term);
 const book=page==='reference'?visibleSections(bookSections,r=>nameMatches(r.output,bookTerm)||('station' in r&&(nameMatches(r.resultIcon,bookTerm)||normalize(r.station+' '+(r.potion??'')).includes(bookTerm))),bookLimit,bookCategory):null;
 const inventoryGroups=hard&&page==='trainer'&&!reviewWaiting?visibleSections(inventorySections,id=>nameMatches(id,inventoryTerm),Infinity,inventoryCategory):null;
 const potionName=(id:string)=>id.replaceAll('_',' ');
 return <div className="trainer-root" onContextMenu={e=>{if((e.target as HTMLElement).closest('.inventory-panel,.crafting-area'))e.preventDefault();}} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={()=>{drag.current=null;}}>
 {held&&<div ref={cursorRef} className="held-cursor" aria-hidden="true" style={{left:pointer.current.x+14,top:pointer.current.y+14}}><Icon id={held.id}/>{held.n>1&&<b className="qty">{held.n}</b>}</div>}
 <header className="topbar"><a className="brand" href="#" onClick={e=>{e.preventDefault();setPage('trainer');}}><span className="brand-mark">▦</span><span>CRAFTING<span className="brand-sub">FIELDNOTES</span></span></a><nav aria-label="Main navigation"><button className={page==='trainer'?'nav-active':''} onClick={()=>setPage('trainer')}>Crafting Table</button><button className={page==='reference'?'nav-active':''} onClick={()=>setPage('reference')}>Recipe Book <span>↗</span></button></nav><div className="header-controls"><button className="language" onClick={()=>setSaved(s=>({...s,language:lang==='en'?'no':'en'}))} aria-label="Switch item language"><span className={lang==='en'?'on':''}>EN</span><i>/</i><span className={lang==='no'?'on':''}>NO</span></button><button className="settings-button" aria-label="Settings" title="Settings" onClick={()=>setSettings(true)}><span aria-hidden="true">⚙</span></button></div></header>
 <main><section className="intro"><div><p className="eyebrow"><span className="live-dot"/> MINECRAFT JAVA {version}</p><h1>Good runs start<br/>with <em>muscle memory.</em></h1><p className="intro-text">Less time in the crafting menu. More time in the run.<br/>Learn recipes from across the crafting catalog.</p></div><div className="intro-art" aria-hidden="true"><div className="art-grid"><Icon id="iron_pickaxe" large/><Icon id="ender_eye" large/><Icon id="oak_boat" large/></div><span>PREPARE. CRAFT. REPEAT.</span></div></section>
 {storageError&&<p role="alert" className="notice">Browser storage is unavailable. Progress will last for this visit only.</p>}
 {page==='reference'?<section className="book"><div className="section-title"><div><p className="eyebrow">THE RUNNER’S HANDBOOK</p><h2>Recipe Book</h2></div><button onClick={()=>setPage('trainer')}>← Back to Crafting Table</button></div><p>{recipes.length} crafting recipes and {stationRecipes.length} recipes for other stations in Minecraft Java Edition {version}.</p>
 <CategoryPicker label="Recipe Book category" value={bookCategory} onChange={id=>{setBookCategory(id);setBookLimit(36);}} lang={lang}/>
 <label className="search">⌕ <input aria-label="Search recipes" value={bookQuery} onChange={e=>{setBookQuery(e.target.value);setBookLimit(36);}} placeholder={lang==='en'?'Search recipes…':'Søk etter oppskrifter…'} /></label>
 {book?.groups.map(section=><section className="catalog-section" key={section.id}><h3>{creativeName(section.id,lang)}</h3><div className="reference-cards">{section.items.map(r=><details className="reference-card" key={r.id} data-recipe-id={r.id} onToggle={e=>{
  if(e.currentTarget.open&&'pattern' in r&&r.id===current.id&&!answered&&!reviewWaiting)submit('reveal');
 }}><summary><Icon id={'station' in r?r.resultIcon:r.output}/><span>{'station' in r?(r.trim?'Armor trim':itemName(r.resultIcon,lang)):itemName(r.output,lang)}{'station' in r&&r.potion&&' · '+potionName(r.potion)}{r.count>1&&' ×'+r.count}<small>{'station' in r?r.station:'Crafting Table'}</small></span></summary>
 {'pattern' in r?referenceView(r):<p>{r.inputs.map(input=>[input.items.map(id=>itemName(id,lang)).join(' / '),input.potion&&potionName(input.potion)].filter(Boolean).join(' · ')).join(' + ')}</p>}
 </details>)}</div></section>)}
 {!book?.total&&<p>No recipes match your search.</p>}{(book?.total??0)>bookLimit&&<button onClick={()=>setBookLimit(n=>n+36)}>Show more recipes</button>}<h2>Norwegian vocabulary</h2><p>Pairings supplied by you, preserved exactly as written.</p><div className="vocabulary-list">{VOCABULARY.map(([left,right])=><div key={left} data-vocabulary={left}><span>{left}</span><span>→</span><span>{right}</span></div>)}</div></section>:<>
 <section className="toolbar"><div className="mode-tabs" role="group" aria-label="Training mode">{(['learn','review','game'] as const).map(m=><button key={m} className={mode===m?'active':''} onClick={()=>switchMode(m)}>{m[0].toUpperCase()+m.slice(1)} Mode</button>)}</div><div className="difficulty"><span>INVENTORY</span><select aria-label="Inventory difficulty" value={saved.difficulty} onChange={e=>{const d=e.target.value as 'easy'|'hard';setSaved(s=>({...s,difficulty:d}));supply(current,d);}}><option value="easy">Easy · ingredients supplied</option><option value="hard">Hard · find ingredients</option></select></div></section>
 <div className={mode==='game'?'workspace':'workspace full-workspace'}><section className="workbench panel"><div className="panel-heading"><span><i className="live-dot"/>{mode.toUpperCase()} MODE</span><button className="plain" onClick={()=>setHelp(true)}>How to play <span>?</span></button></div>
 {reviewWaiting?<div className="empty">
 <h2>{finished?'Review results':'Review Mode'}</h2>
 {finished&&<p role="status">{score} / {REVIEW_LENGTH} correct ({100*score/REVIEW_LENGTH}%)</p>}
 {finished&&<div className="review-questions">
  <div className="review-circles" role="group" aria-label="Review question results">
   {reviewAnswers.map((answer,index)=><button type="button" key={answer.id}
    className={answer.correct?'review-correct':'review-incorrect'}
    aria-label={`Question ${index+1}: ${answer.correct?'Correct':'Incorrect'}`}
    aria-pressed={selectedReviewQuestion===index}
    onClick={()=>setSelectedReviewQuestion(selectedReviewQuestion===index?null:index)}>
    <span aria-hidden="true">{answer.correct?'✓':'×'}</span>
   </button>)}
  </div>
  {selectedReviewQuestion!==null&&(()=>{
   const answer=reviewAnswers[selectedReviewQuestion];
   const recipe=byId.get(answer.id);
   return <section className="review-question-detail">
    <h3>{itemName(recipe?.output??answer.id,lang)} · {answer.correct?'Correct':'Incorrect'}</h3>
    {answer.grid&&<><h4>Your submission</h4><div className="mini-grid">{answer.grid.map((cell,i)=>
     <span key={i} title={cell?itemName(cell.id,lang):'Empty slot'}>{cell&&<><Icon id={cell.id}/>{cell.n>1&&<b className="qty">{cell.n}</b>}</>}</span>
    )}</div></>}
    {recipe&&<><h4>Correct recipe</h4>{referenceView(recipe)}</>}
   </section>;
  })()}
 </div>}
 <p>{eligible} eligible {eligible===1?'recipe':'recipes'}.</p>
 {eligible<REVIEW_LENGTH&&<p>Encounter more recipes in Learn or Game Mode to reach 10 eligible recipes.</p>}
 <button className="primary" disabled={eligible<REVIEW_LENGTH} onClick={startReview}>Start Review</button></div>:<>
 <div className="target" data-recipe-id={current.id} data-question-id={mode==='game'?questionRef.current:undefined}><span className="target-icon"><Icon id={current.output} large/></span><div><p className="eyebrow">YOUR NEXT CRAFT{mode!=='learn'&&<span> / {mode==='review'?`${round} OF ${REVIEW_LENGTH}`:String(round).padStart(2,'0')}</span>}</p><h2>{itemName(current.output,lang)}</h2><p>{`${current.count} ${current.count===1?'item':'items'} · ${current.shapeless?'Shapeless recipe':'Shaped recipe'} · ${['','Essential','Runner','Advanced'][current.difficulty]}`}</p> {mode==='review'&&<p>{progress?.successfulReviews??0} / {progress?.requiredReviews??3} correct reviews</p>}</div></div>
 <div className={`crafting-area ${status}`}><div><div className="grid-label">{lang==='en'?'Crafting':'Fremstilling'}<span>3 × 3</span></div><div className="craft-grid">{grid.map((s,i)=>slot(s,i,'grid'))}</div></div></div>
 <div className="grid-controls"><button className="plain" onClick={clear}>↺ Clear grid</button></div>
 <p className={`feedback ${status}`} role="status"><span>{status==='valid'?'✓':status==='wrong'?'!':'↳'}</span>{feedback}</p>
 {gameOver?<div className="game-end"><h2>Run complete.</h2><p>Final score: <b>{score}</b> points. Your missed recipes are saved for review.</p><button className="primary" onClick={()=>begin()}>Restart run →</button></div>:<div className="action-row">
 {answered ? <>
  {status!=='valid'&&mode==='learn'&&(retrying?<button className="primary" onClick={checkRetry}>Check Recipe</button>:<button className="primary" onClick={retry}>Retry this recipe</button>)}
  {mode!=='review'&&status!=='valid'&&<button onClick={()=>next()}>Next recipe</button>}
 </>:<><button className="primary" onClick={()=>submit()}>Check Recipe</button><button onClick={()=>submit('skip')}>I don’t know</button></>}
 </div>}


 </>}
 </section>{mode==='game'&&<aside className="sidebar game-sidebar"><section className="panel session"><p className="eyebrow">YOUR SESSION</p><h3>Every craft counts.</h3><div className="session-stat"><strong>{String(score).padStart(3,'0')}</strong><span>POINTS</span></div><div className="meter"><span>HEARTS</span><b className="hearts">{'♥'.repeat(Math.ceil(survival.health/2))}<small> {survival.health.toFixed(1)}/20</small></b></div><div className="meter"><span>HUNGER</span><b><span className="hunger-icons" aria-hidden="true">{Array.from({length:10},(_,i)=><span key={i} className={survival.hunger>=(i+1)*2?'full':survival.hunger>i*2?'half':'empty'}>◆</span>)}</span><small className="hunger-value">{survival.hunger}/20</small></b></div><div className="meter"><span>SATURATION</span><b>{Number(survival.saturation.toFixed(2))}/{survival.hunger}</b></div><div className="meter"><span>ARMOR</span><b>{Object.values(survival.armor).reduce((n,id)=>n+(armorPoints[id]||0),0)}/20</b></div><p className="muted">{Object.values(survival.armor).map(id=>itemName(id,lang)).join(', ')||'No armor equipped'}</p>{Object.entries(supplies).filter(([,n])=>n>0).map(([id,n])=><button className="supply-item" disabled={gameOver} key={id} onClick={()=>{setSupplies(s=>({...s,[id]:s[id]-1}));setGame(g=>({...g,survival:{...g.survival,armor:{...g.survival.armor,[id]:id}}}));}}><Icon id={id}/>Equip {itemName(id,lang)} ×{n}</button>)}<section className="food-inventory" aria-label="Earned food inventory"><h3>Food inventory</h3><p className="food-schedule">{game.completed} resolved · next hunger loss in {5-game.completed%5} questions</p>
 {Object.entries(game.pending).map(([key,reward])=>{const f=foodData(reward.id)!;return <article className="food-card pending-food" key={key}><div className="food-title"><Icon id={reward.id}/><b>{itemName(reward.id,lang)} × {reward.n}</b></div><p>First-try reward · +{f.nutrition} hunger / +{f.saturation} saturation{!f.edible?' per bite':''}</p>{f.note&&<p className="food-note">{f.note}</p>}<div className="food-actions"><button disabled={!canEat(game,reward.id)} title={eatReason(game,reward.id)} onClick={()=>setGame(g=>eatReward(g,key))}>Eat now</button><button onClick={()=>setGame(g=>storeReward(g,key))}>Store food</button></div>{eatReason(game,reward.id)&&eatReason(game,reward.id)!==f.note&&<p className="food-note">{eatReason(game,reward.id)}</p>}</article>;})}
 {Object.entries(game.foods).map(([id,n])=>{const f=foodData(id)!;return <article className="food-card stored-food" key={id}><div className="food-title"><Icon id={id}/><b>{itemName(id,lang)} × {n}</b></div><p>+{f.nutrition} hunger / +{f.saturation} saturation{!f.edible?' per bite':''}</p>{f.note&&<p className="food-note">{f.note}</p>}<button disabled={!canEat(game,id)} title={eatReason(game,id)} onClick={()=>setGame(g=>eatStored(g,id))}>Eat one</button>{eatReason(game,id)&&eatReason(game,id)!==f.note&&<p className="food-note">{eatReason(game,id)}</p>}</article>;})}
 {!Object.keys(game.foods).length&&!Object.keys(game.pending).length&&<p className="muted">No earned food yet. Craft an edible target correctly on its first answer to earn its output.</p>}
 {Object.keys(game.remainders).length>0&&<p className="food-note">Kept containers: {Object.entries(game.remainders).map(([id,n])=>itemName(id,lang)+' × '+n).join(', ')}</p>}
 </section><p className="muted">Refreshing or leaving this page ends the current run.</p><button className="plain wide" onClick={()=>begin()}>↻ Restart session</button></section>
 <section className="fieldnote"><span className="note-number">FIELDNOTE / 001</span><h3>{hard?'Find it. Then craft it.':'Build the habit.'}</h3><p>{hard?'Search your creative inventory in the selected item language. Pick a stack, then arrange it on the workbench.':'Your inventory contains exactly what this recipe needs. Click to pick up a stack; right-click to place one.'}</p><div className="note-bottom">JAVA EDITION <span>{version}</span></div></section></aside>}</div>
 {!reviewWaiting&&<section className="inventory-panel panel"><div className="inventory-heading"><div><p className="eyebrow">{hard?'CREATIVE INVENTORY':'YOUR INVENTORY'}</p><h3>{hard?'Find your ingredients.':'Everything you need.'}</h3></div><div className="held">{held?<><Icon id={held.id}/><span>Holding <b>{itemName(held.id,lang)} × {held.n}</b></span></>:<span>Nothing in hand</span>}</div></div>{hard&&<><CategoryPicker label="Creative inventory category" value={inventoryCategory} onChange={setInventoryCategory} lang={lang}/><label className="search"><span>⌕</span><input aria-label="Search creative inventory" placeholder={lang==='en'?'Search items…':'Søk etter gjenstander…'} value={query} onChange={e=>setQuery(e.target.value)}/><span>{lang==='en'?'Search':'Søk'}</span></label>{inventoryGroups?.groups.map(section=><section className="catalog-section" key={section.id}><h4>{creativeName(section.id,lang)}</h4><div className="creative-items">{section.items.map(id=><button key={id} title={itemName(id,lang)} disabled={gameOver||status==='valid'} onClick={()=>{if(held){setFeedback('Place or clear the held stack before selecting another.');return;}setHeld({id,n:stackLimit(id)});}}><Icon id={id}/><span>{itemName(id,lang)}</span></button>)}</div></section>)}
 {!inventoryGroups?.total&&<p>No items match in {lang==='en'?'English':'Norwegian'}. Try another search.</p>}</>}<div className="inventory-grid">{Array.from({length:Math.max(9,inventory.length)},(_,i)=>slot(inventory[i]||null,i,'inventory'))}</div><div className="inventory-help"><span><b>CLICK</b> Pick up / place</span><span><b>DOUBLE-CLICK</b> Gather matching items</span><span><b>RIGHT-CLICK</b> Split / place one</span><span><b>DRAG</b> Distribute</span><span><b>HOTKEYS</b> Move inventory stacks</span></div></section>}
 <section className="learning-strip"><div><span className="small-cube">▧</span><div><h3>A stronger Recipe Book.</h3><p>Your misses take priority in Review Mode. Progress stays in this browser.</p></div></div><button onClick={()=>switchMode('review')}>{eligible} to review <span>→</span></button></section>
 {mode==='review'&&<>
 <section className="review-history panel">
  <div className="section-title"><h2>Flagged Recipes</h2><span>{flaggedIds.length} distinct recipes</span></div>
  {flaggedIds.length?<div className="history-table">{flaggedIds.map(id=>{
   const p=saved.progress[id];
   return <article key={id} data-history-id={id}>
    <div><b>{itemName(byId.get(id)?.output??id,lang)}</b>
     {p.sourceMode&&<span>{p.sourceMode[0].toUpperCase()+p.sourceMode.slice(1)} Mode</span>}
    </div>
    <div><span>{p.successfulReviews} / {p.requiredReviews} correct reviews</span></div>
   </article>;
  })}</div>:<p>No flagged recipes yet.</p>}
 </section>
 <section className="review-history panel">
  <div className="section-title"><h2>Review sessions</h2></div>
  {saved.reviewSessions.length?Array.from(saved.reviewSessions.entries()).reverse().map(([index,session])=><details className="reference-card" key={index}>
   <summary>Session {index+1} · {new Date(session.completedAt).toLocaleString()} · {session.answers.filter(answer=>answer.correct).length} / {session.answers.length} correct</summary>
   <div className="history-table">{session.answers.map(answer=><article key={answer.id}>
    <b>{itemName(byId.get(answer.id)?.output??answer.id,lang)}</b>
    <span>{answer.correct?'Correct':'Incorrect'}</span>
   </article>)}</div>
  </details>):<p>No completed sessions yet.</p>}
 </section>
 </>}


 </>}
 <footer><span>CRAFTING FIELDNOTES <i>·</i> Made for the next run.</span><div><button onClick={()=>setHelp(true)}>Trainer rules</button><button onClick={()=>{if(confirm('Reset all recipe learning progress? Language and inventory settings will be kept.')){paused.current={};commit({...savedRef.current,progress:{},completedQuestions:0,reviewSessions:[]});begin('learn');}}}>Reset progress</button></div><span>Unofficial Minecraft trainer</span></footer>
 </main>
 {reference&&<div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-labelledby="ref-title"><button className="close" autoFocus onClick={()=>setReference(null)} aria-label="Close recipe reference">×</button><p className="eyebrow">RECIPE REFERENCE</p><h2 id="ref-title">{itemName(reference.output,lang)}</h2>{referenceView(reference)}<div className="action-row">{mode==='learn'&&<button className="primary" onClick={retry}>Retry this recipe</button>}<button onClick={()=>{setPage('trainer');next();}}>{mode==='review'&&round===REVIEW_LENGTH?'See results':'Next recipe'}</button></div></section></div>}
 {settings&&<div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
  <button className="close" autoFocus onClick={closeSettings} aria-label="Close settings">×</button>
  <h2 id="settings-title">Settings</h2>
  <h3>Inventory hotkeys</h3>
  <p>Choose a binding and press a key. Hover over a crafting slot and press the hotkey to move the entire stack from that inventory slot.</p>
  <div className="hotkey-list">{hotkeys.map((key,index)=><label key={index}>
   <span>Inventory slot {index+1}</span><button type="button" aria-label={`Change hotkey for inventory slot ${index+1}`}
    onClick={()=>setBindingSlot(index)} onKeyDown={event=>rebind(event,index)}>{bindingSlot===index?'Press a key':key.toUpperCase()}</button>
  </label>)}</div>
 </section></div>}
 {help&&<div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-labelledby="help-title"><button className="close" autoFocus onClick={()=>setHelp(false)} aria-label="Close help">×</button><p className="eyebrow">THE CRAFTER’S HANDBOOK</p><h2 id="help-title">A few rules for the run.</h2><p><b>Controls.</b> Left-click picks up, places, stacks, or swaps. Right-click picks up half or places one. With a stack held, left-drag divides it equally across eligible slots; right-drag places one in each. Touch: tap to pick up and place. Keyboard: Tab between slots, Enter to pick up/place, or hover over a crafting slot and press its inventory hotkey to move a stack. Clear grid returns items to inventory.</p><p><b>Check explicitly.</b> Check Recipe, I don’t know, or revealing the answer records the first result. One ingredient is consumed from every occupied slot after a successful craft. Output quantities follow vanilla recipes.</p>{mode==='game'&&<><p><b>Game survival model.</b> Start with {CONFIG.maxHealth} health, {CONFIG.maxHunger} hunger and {CONFIG.maxSaturation} saturation. Each miss deals {CONFIG.damage} damage, reduced by {CONFIG.armorReductionPerPoint*100}% per armor point. Iron armor provides 2/6/5/2 points. A correct target craft adds 100 points and heals {CONFIG.heal} health if hunger ≥18 and saturation ≥1, consuming 1 saturation without an additional hunger charge. Hunger drops directly by one point every five resolved Game questions, even when saturated. Retries and food actions do not count. Eating uses the existing trainer’s nutrition and saturation values, with saturation capped at resulting hunger, then triggers the same healing check when injured. These are trainer rules, not a simulation of Minecraft combat. Health at zero ends the run.</p><p><b>Game crafting.</b> Edible target outputs crafted correctly on the first answer are awarded once. Eat one now if hungry, or store the remaining stack. Food status-effect and placed-cake limitations are labeled on the food card. Returned bowls/bottles are kept. Correctly crafted armor can be equipped in the sidebar. The normal inventory supplies the requested recipe in Easy; use creative search in Hard.</p></>}<p><b>Review.</b> Each session has ten different recipes. Previously missed recipes are favored. A fresh cycle starts at three correct reviews. After the first encounter, each miss before mastery adds two required reviews. Earned correct reviews carry forward. A miss on a mastered recipe in Learn or Game starts a fresh three-review cycle.</p><p><b>Sources.</b> Recipe JSON, item tags, textures, and English/Norwegian strings were extracted from the official Java {version} client and asset index. <a href="https://piston-meta.mojang.com/mc/game/version_manifest_v2.json" target="_blank" rel="noreferrer">Mojang version manifest ↗</a></p></section></div>}
 </div>;
}
export const appRoot=createRoot(document.getElementById('root')!);
appRoot.render(<App/>);

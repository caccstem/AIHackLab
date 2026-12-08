import React,{useState,useEffect,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {recipes,itemIds,itemName,texture} from './data';
import type {Lang} from './data';
import {matches,consume,transfer,distribute,stackLimit,stash,normalize,armorPoints,CONFIG} from './engine';
import type {Cell,Recipe} from './engine';
import {resolve,reviewSession,REVIEW_LENGTH,parseSaved} from './progression';
import type {Saved,Mode} from './progression';
import {recipeWeight,weightedPick,searchHints,VOCABULARY} from './preferences';
import {specialResult} from './special';
import {freshGame,resolveGame,foodData,storeReward,eatReward,eatStored,canEat,eatReason} from './game';
import './style.css';
const ids=recipes.map(r=>r.id), byId=new Map(recipes.map(r=>[r.id,r]));
const KEY='crafting-fieldnotes-v1';
function load(){try{return parseSaved(localStorage.getItem(KEY));}catch{return parseSaved(null);}}
function Icon({id,large=false}:{id:string,large?:boolean}){const src=texture(id),[failed,setFailed]=useState('');if(!src||failed===src)return <span className={large?'item-fallback large':'item-fallback'} title={'Verified inventory icon unavailable: '+id.split('#')[0]} aria-hidden="true">{id.split('#')[0].slice(0,2).toUpperCase()}<small>?</small></span>;return <img className={large?'item large':'item'} width="64" height="64" src={src} alt="" draggable={false} onError={()=>setFailed(src)}/>;}
function App(){
 const [bookLimit,setBookLimit]=useState(36),[itemLimit,setItemLimit]=useState(96);
 const [saved,setSaved]=useState<Saved>(load),[mode,setMode]=useState<Mode>('learn'),[page,setPage]=useState('trainer');
 const [current,setCurrent]=useState(()=>weightedPick(recipes,r=>recipeWeight(r.output))!),[grid,setGrid]=useState<Cell[]>(Array(9).fill(null)),[inventory,setInventory]=useState<Cell[]>([]),[held,setHeld]=useState<Cell>(null);
 const [score,setScore]=useState(0),[answered,setAnswered]=useState(false),[revealed,setRevealed]=useState(false),[feedback,setFeedback]=useState('Arrange the ingredients, then check your recipe.'),[status,setStatus]=useState('neutral');
 const [game,setGame]=useState(()=>freshGame('initial')),[supplies,setSupplies]=useState<Record<string,number>>({}),[one,setOne]=useState(false),[query,setQuery]=useState(''),[reference,setReference]=useState<Recipe|null>(null),[help,setHelp]=useState(false),[round,setRound]=useState(1),[reviewIds,setReviewIds]=useState<string[]>([]),[retrying,setRetrying]=useState(false),[finished,setFinished]=useState(false),[storageError,setStorageError]=useState(false);
 const drag=useRef<{zone:'grid'|'inventory',index:number,indices:number[],right:boolean,x:number,y:number,moved:boolean,hadHeld:boolean}|null>(null);
 const savedRef=useRef(saved);savedRef.current=saved;
 const resolvedRef=useRef(false),cursorRef=useRef<HTMLDivElement>(null),pointer=useRef({x:0,y:0});
 function commit(value:Saved){savedRef.current=value;setSaved(value);}
 const survival=game.survival;
 const questionRef=useRef(''),gameIdRef=useRef('initial'),sequenceRef=useRef(0);
 const advanceTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const lang=saved.language,hard=saved.difficulty==='hard',gameOver=mode==='game'&&survival.health<=0;
 const historyIds=ids.filter(id=>saved.progress[id]?.totalMistakes)
  .sort((a,b)=>(saved.progress[b].lastMistakeAt??'').localeCompare(saved.progress[a].lastMistakeAt??''));
 const backlog=historyIds.filter(id=>!saved.progress[id].mastered).length;
 const progress=saved.progress[current.id];
 function cancelAdvance(){if(advanceTimer.current!==null){clearTimeout(advanceTimer.current);advanceTimer.current=null;}}
 useEffect(()=>cancelAdvance,[]);
 useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(saved));}catch{setStorageError(true);}},[saved]);
 function supply(r:Recipe,difficulty=saved.difficulty){setGrid(Array(9).fill(null));setHeld(null);setInventory(difficulty==='easy'?stash([],r.ingredients.map(i=>({id:i.alternatives[0],n:i.quantity}))):[]);setQuery('');}
 useEffect(()=>{supply(current);},[]);
 useEffect(()=>{
  if(!reference&&!help)return;
  const previous=document.activeElement as HTMLElement|null;
  const modal=document.querySelector<HTMLElement>('[role="dialog"]');
  const focusable=()=>Array.from(modal?.querySelectorAll<HTMLElement>('button:not(:disabled), a, input, select, summary, [tabindex="0"]')||[]);
  focusable()[0]?.focus();
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){setReference(null);setHelp(false);}if(e.key==='Tab'){const list=focusable(),first=list[0],last=list.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}};
  document.addEventListener('keydown',key);const old=document.body.style.overflow;document.body.style.overflow='hidden';
  return ()=>{document.removeEventListener('keydown',key);document.body.style.overflow=old;previous?.focus();};
 },[reference,help]);
 function choose(m:Mode,count:number){
  const pool=recipes.filter(r=>r.id!==current.id&&(m!=='game'||r.difficulty<=Math.min(3,1+Math.floor(count/300))));
  return weightedPick(pool,r=>m==='learn'?recipeWeight(r.output):1)!;
 }
 function assign(r:Recipe,m:Mode){
  if(m==='game')questionRef.current=gameIdRef.current+':'+(++sequenceRef.current);
  resolvedRef.current=false;
  setCurrent(r);setAnswered(false);setRetrying(false);setRevealed(false);setReference(null);
  supply(r);setStatus('neutral');setFeedback('Arrange the ingredients, then check your recipe.');
 }
 function begin(m:Mode=mode){
  cancelAdvance();
  setPage('trainer');setMode(m);setScore(0);setRound(1);setFinished(false);setReference(null);setHeld(null);
  if(m==='game'){
   gameIdRef.current=globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
   sequenceRef.current=0;setGame(freshGame(gameIdRef.current));setSupplies({});
  }
  const queue=m==='review'?reviewSession(savedRef.current,ids):[];
  setReviewIds(queue);
  if(m==='review'&&!queue.length){setFinished(true);return;}
  assign(m==='review'?byId.get(queue[0])!:choose(m,0),m);
 }
 function next(points=score){
  cancelAdvance();setReference(null);
  if(mode==='review'&&round>=reviewIds.length){setFinished(true);setHeld(null);return;}
  assign(mode==='review'?byId.get(reviewIds[round])!:choose(mode,points),mode);
  setRound(round+1);
 }
 function advance(points=score){advanceTimer.current=setTimeout(()=>next(points),850);}
 function clear(){setInventory(old=>stash(old,[...grid,held]));setGrid(Array(9).fill(null));setHeld(null);}
 function submit(giveUp=false,solution=false){
  if(resolvedRef.current||answered||gameOver||finished)return;
  resolvedRef.current=true;
  const correct=!giveUp&&!solution&&matches(grid,current);
  setAnswered(true);
  commit(resolve(savedRef.current,current.id,mode,correct));
  const result=correct?specialResult(grid,current):{id:current.output,n:current.count};
  if(mode==='game'){
   const questionId=questionRef.current;
   setGame(g=>resolveGame(g,questionId,correct,solution||revealed,result));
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
   setFeedback(mode==='review'?'Incorrect. Your streak reset and two reviews were added.':'Incorrect. Saved for review.');
   if(mode!=='game')setReference(current);
  }
 }
 function retry(){
  supply(current);setReference(null);setRetrying(true);setStatus('neutral');setFeedback('Try the recipe again.');
 }
 function checkRetry(){
  if(advanceTimer.current!==null)return;
  const correct=matches(grid,current);
  setStatus(correct?'valid':'wrong');
  setFeedback(correct?'Correct!':'Incorrect. Try again.');
  if(correct){setGrid(consume(grid,current));advance();}
 }
 function interact(zone:'grid'|'inventory',i:number,right=false){if(gameOver||finished||advanceTimer.current!==null)return;const result=transfer(zone==='grid'?grid:inventory,i,held,right);if(zone==='grid')setGrid(result.cells);else setInventory(result.cells);setHeld(result.held);}
 function pointerDown(e:React.PointerEvent,zone:'grid'|'inventory',i:number){pointer.current={x:e.clientX,y:e.clientY};if(![0,2].includes(e.button)||gameOver||finished||advanceTimer.current!==null)return;e.preventDefault();drag.current={zone,index:i,indices:[i],right:e.button===2||(e.pointerType==='touch'&&one&&!!held),x:e.clientX,y:e.clientY,moved:false,hadHeld:!!held};if(!held)interact(zone,i,e.button===2);}
 function pointerMove(e:React.PointerEvent){pointer.current={x:e.clientX,y:e.clientY};if(cursorRef.current){cursorRef.current.style.left=e.clientX+14+'px';cursorRef.current.style.top=e.clientY+14+'px';}const d=drag.current;if(!d)return;if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>5)d.moved=true;const el=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-zone]');if(el?.dataset.zone==='grid'&&d.hadHeld&&held){if(d.zone!=='grid'){d.zone='grid';d.indices=[];}const i=Number(el.dataset.index);if(!d.indices.includes(i))d.indices.push(i);el.classList.add('drag-selected');}}
 function pointerUp(e:React.PointerEvent){const d=drag.current;drag.current=null;document.querySelectorAll('.drag-selected').forEach(e=>e.classList.remove('drag-selected'));if(!d)return;if(d.hadHeld){if(d.moved&&d.zone==='grid'){const result=distribute(grid,d.indices,held,d.right);setGrid(result.cells);setHeld(result.held);}else if(!d.moved)interact(d.zone,d.index,d.right);}else if(d.moved){const el=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-zone]');if(el&&(el.dataset.zone!==d.zone||Number(el.dataset.index)!==d.index))interact(el.dataset.zone as 'grid'|'inventory',Number(el.dataset.index),d.right);}}
 function slot(s:Cell,i:number,zone:'grid'|'inventory'){return <button key={i} className={`slot ${s?'filled':''}`} data-zone={zone} data-index={i} aria-label={`${zone} slot ${i+1}: ${s?itemName(s.id,lang)+' × '+s.n:'empty'}`} title={s?itemName(s.id,lang)+' × '+s.n:'Empty slot'} onContextMenu={e=>e.preventDefault()} onPointerDown={e=>pointerDown(e,zone,i)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();interact(zone,i,e.shiftKey||(one&&!!held));}}}>{s&&<><Icon id={s.id}/>{(zone!=='grid'||s.n!==1)&&<b className="qty">{s.n}</b>}</>}</button>;}
 function referenceView(r:Recipe){const counts=r.ingredients.map(i=>`${i.quantity} × ${itemName(i.alternatives[0],lang)}${i.alternatives.length>1?' (alternatives accepted)':''}`);return <><div className="recipe-preview"><div className="mini-grid">{Array.from({length:9},(_,i)=>{const a=r.pattern[Math.floor(i/3)]?.[i%3];return <span key={i} title={a?.map(id=>itemName(id,lang)).join(' / ')}>{a&&<Icon id={a[0]}/>}</span>;})}</div></div><p>{r.shapeless?'Shapeless: place the ingredients in any separate slots.':'Shaped: valid offsets and horizontal mirrors are accepted.'}</p><p className="ingredient-list">{counts.join(' · ')}</p>{mode==='learn'&&searchHints(r.output,lang).length>0&&<p className="search-hints"><b>Search-crafting hints:</b> {searchHints(r.output,lang).map(h=><code key={h}>{h}</code>)}</p>}{r.note&&<p>{r.note}</p>}{r.ingredients.some(i=>i.alternatives.length>1)&&<details><summary>Accepted ingredient alternatives</summary>{r.ingredients.filter(i=>i.alternatives.length>1).map((i,n)=><p key={n}>{i.alternatives.map(id=>itemName(id,lang)).join(' / ')}</p>)}</details>}</>;}
 const filtered=itemIds.filter(id=>normalize(itemName(id,lang)).includes(normalize(query)));
 return <div className="trainer-root" onContextMenu={e=>{if((e.target as HTMLElement).closest('.inventory-panel,.crafting-area'))e.preventDefault();}} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={()=>{drag.current=null;}}>
 {held&&<div ref={cursorRef} className="held-cursor" aria-hidden="true" style={{left:pointer.current.x+14,top:pointer.current.y+14}}><Icon id={held.id}/><b className="qty">{held.n}</b></div>}
 <header className="topbar"><a className="brand" href="#" onClick={e=>{e.preventDefault();setPage('trainer');}}><span className="brand-mark">▦</span><span>CRAFTING<span className="brand-sub">FIELDNOTES</span></span></a><nav aria-label="Main navigation"><button className={page==='trainer'?'nav-active':''} onClick={()=>setPage('trainer')}>Crafting Table</button><button className={page==='reference'?'nav-active':''} onClick={()=>setPage('reference')}>Recipe Book <span>↗</span></button></nav><button className="language" onClick={()=>setSaved(s=>({...s,language:lang==='en'?'no':'en'}))} aria-label="Switch item language"><span className={lang==='en'?'on':''}>EN</span><i>/</i><span className={lang==='no'?'on':''}>NO</span></button></header>
 <main><section className="intro"><div><p className="eyebrow"><span className="live-dot"/> MINECRAFT JAVA 1.16.1 <span className="sep">/</span> SPEEDRUN TRAINING</p><h1>Good runs start<br/>with <em>muscle memory.</em></h1><p className="intro-text">Less time in the crafting menu. More time in the run.<br/>Learn the recipes that get you to the End.</p></div><div className="intro-art" aria-hidden="true"><div className="art-grid"><Icon id="iron_pickaxe" large/><Icon id="ender_eye" large/><Icon id="oak_boat" large/></div><span>PREPARE. CRAFT. REPEAT.</span></div></section>
 {storageError&&<p role="alert" className="notice">Browser storage is unavailable. Progress will last for this visit only.</p>}
 {page==='reference'?<section className="book"><div className="section-title"><div><p className="eyebrow">THE RUNNER’S HANDBOOK</p><h2>Recipe Book</h2></div><button onClick={()=>setPage('trainer')}>← Back to Crafting Table</button></div><p>{recipes.length} crafting recipes, including special crafting families. Vanilla crafting recipes extracted from Mojang’s Java 1.16.1 client. English explanations; item names follow your language setting. Cooking recipes are excluded.</p><label className="search">⌕ <input value={query} onChange={e=>setQuery(e.target.value)} placeholder={lang==='en'?'Search recipes…':'Søk etter oppskrifter…'} /></label><div className="reference-cards">{recipes.filter(r=>normalize(itemName(r.output,lang)).includes(normalize(query))).slice(0,bookLimit).map(r=><details className="reference-card" key={r.id} onToggle={e=>{if(e.currentTarget.open&&r.id===current.id&&!answered){if(mode==='review')submit(true,true);else if(mode==='game'){setRevealed(true);setFeedback('Solution consulted: this question cannot award food.');}}}}><summary><Icon id={r.output}/>{itemName(r.output,lang)}</summary>{referenceView(r)}</details>)}</div>{recipes.filter(r=>normalize(itemName(r.output,lang)).includes(normalize(query))).length>bookLimit&&<button onClick={()=>setBookLimit(n=>n+36)}>Show more recipes</button>}<h2>Norwegian vocabulary</h2><p>Pairings supplied by you, preserved exactly as written.</p><div className="vocabulary-list">{VOCABULARY.map(([left,right])=><div key={left} data-vocabulary={left}><span>{left}</span><span>→</span><span>{right}</span></div>)}</div></section>:<>
 <section className="toolbar"><div className="mode-tabs" role="group" aria-label="Training mode">{(['learn','review','game'] as const).map(m=><button key={m} className={mode===m?'active':''} onClick={()=>begin(m)}>{m[0].toUpperCase()+m.slice(1)} Mode</button>)}</div><div className="difficulty"><span>INVENTORY</span><select aria-label="Inventory difficulty" value={saved.difficulty} onChange={e=>{const d=e.target.value as 'easy'|'hard';setSaved(s=>({...s,difficulty:d}));supply(current,d);}}><option value="easy">Easy · ingredients supplied</option><option value="hard">Hard · find ingredients</option></select></div></section>
 <div className="workspace"><section className="workbench panel"><div className="panel-heading"><span><i className="live-dot"/>{mode.toUpperCase()} MODE</span><button className="plain" onClick={()=>setHelp(true)}>How to play <span>?</span></button></div>
 {mode==='review'&&finished?<div className="empty">
 <h2>{reviewIds.length?'Review results':'Review complete'}</h2>
 {reviewIds.length?<p role="status">{score} / {REVIEW_LENGTH} correct</p>:<p>Fewer than ten unmastered recipes are available.</p>}
 {reviewIds.length>0&&<button className="primary" onClick={()=>begin('review')}>Start a new review</button>}
 <button onClick={()=>begin('learn')}>Learn Mode</button></div>:<>
 <div className="target" data-recipe-id={current.id} data-question-id={mode==='game'?questionRef.current:undefined}><span className="target-icon"><Icon id={current.output} large/></span><div><p className="eyebrow">YOUR NEXT CRAFT <span>/ {mode==='review'?`${round} OF ${REVIEW_LENGTH}`:String(round).padStart(2,'0')}</span></p><h2>{itemName(current.output,lang)}</h2><p>{`${current.count} ${current.count===1?'item':'items'} · ${current.shapeless?'Shapeless recipe':'Shaped recipe'} · ${['','Essential','Runner','Advanced'][current.difficulty]}`}</p> {mode==='review'&&<p>{progress?.streak??0} / {progress?.requiredReviews??3} consecutive correct reviews</p>}</div></div>
 <div className={`crafting-area ${status}`}><div><div className="grid-label">{lang==='en'?'Crafting':'Fremstilling'}<span>3 × 3</span></div><div className="craft-grid">{grid.map((s,i)=>slot(s,i,'grid'))}</div></div></div>
 <div className="grid-controls"><button className="plain" onClick={clear}>↺ Clear grid</button><button className={one?'toggle selected':'toggle'} aria-pressed={one} onClick={()=>setOne(!one)}>Place one {one?'ON':'OFF'}</button></div>
 <p className={`feedback ${status}`} role="status"><span>{status==='valid'?'✓':status==='wrong'?'!':'↳'}</span>{feedback}</p>
 {gameOver?<div className="game-end"><h2>Run complete.</h2><p>Final score: <b>{score}</b> points. Your missed recipes are saved for review.</p><button className="primary" onClick={()=>begin()}>Restart run →</button></div>:<div className="action-row">
 {answered ? <>
  {status!=='valid'&&mode==='learn'&&(retrying?<button className="primary" onClick={checkRetry}>Check recipe</button>:<button className="primary" onClick={retry}>Retry this recipe</button>)}
  {status!=='valid'&&<button onClick={()=>next()}>Next recipe</button>}
 </>:<><button className="primary" onClick={()=>submit()}>Check recipe</button><button onClick={()=>submit(true)}>I don’t know</button>
 {mode==='review'&&<button onClick={()=>submit(true,true)}>Reveal answer</button>}</>}
 </div>}


 </>}
 </section><aside className={mode==='game'?'sidebar game-sidebar':'sidebar'}><section className="panel session"><p className="eyebrow">YOUR SESSION</p><h3>{mode==='game'?'Every craft counts.':mode==='review'?'Make it stick.':'A little better, every run.'}</h3><div className="session-stat"><strong>{mode==='game'?String(score).padStart(3,'0'):mode==='review'?`${score}/${REVIEW_LENGTH}`:String(round).padStart(2,'0')}</strong><span>{mode==='game'?'POINTS':mode==='review'?'CORRECT ANSWERS':'CURRENT RECIPE'}</span></div>{mode==='game'?<><div className="meter"><span>HEARTS</span><b className="hearts">{'♥'.repeat(Math.ceil(survival.health/2))}<small> {survival.health.toFixed(1)}/20</small></b></div><div className="meter"><span>HUNGER</span><b><span className="hunger-icons" aria-hidden="true">{Array.from({length:10},(_,i)=><span key={i} className={survival.hunger>=(i+1)*2?'full':survival.hunger>i*2?'half':'empty'}>◆</span>)}</span><small className="hunger-value">{survival.hunger}/20</small></b></div><div className="meter"><span>SATURATION</span><b>{Number(survival.saturation.toFixed(2))}/{survival.hunger}</b></div><div className="meter"><span>ARMOR</span><b>{Object.values(survival.armor).reduce((n,id)=>n+(armorPoints[id]||0),0)}/20</b></div><p className="muted">{Object.values(survival.armor).map(id=>itemName(id,lang)).join(', ')||'No armor equipped'}</p>{Object.entries(supplies).filter(([,n])=>n>0).map(([id,n])=><button className="supply-item" disabled={gameOver} key={id} onClick={()=>{setSupplies(s=>({...s,[id]:s[id]-1}));setGame(g=>({...g,survival:{...g.survival,armor:{...g.survival.armor,[id]:id}}}));}}><Icon id={id}/>Equip {itemName(id,lang)} ×{n}</button>)}<section className="food-inventory" aria-label="Earned food inventory"><h3>Food inventory</h3><p className="food-schedule">{game.completed} resolved · next hunger loss in {5-game.completed%5} questions</p>
 {Object.entries(game.pending).map(([key,reward])=>{const f=foodData(reward.id)!;return <article className="food-card pending-food" key={key}><div className="food-title"><Icon id={reward.id}/><b>{itemName(reward.id,lang)} × {reward.n}</b></div><p>First-try reward · +{f.nutrition} hunger / +{f.saturation} saturation{!f.edible?' per bite':''}</p>{f.note&&<p className="food-note">{f.note}</p>}<div className="food-actions"><button disabled={!canEat(game,reward.id)} title={eatReason(game,reward.id)} onClick={()=>setGame(g=>eatReward(g,key))}>Eat now</button><button onClick={()=>setGame(g=>storeReward(g,key))}>Store food</button></div>{eatReason(game,reward.id)&&eatReason(game,reward.id)!==f.note&&<p className="food-note">{eatReason(game,reward.id)}</p>}</article>;})}
 {Object.entries(game.foods).map(([id,n])=>{const f=foodData(id)!;return <article className="food-card stored-food" key={id}><div className="food-title"><Icon id={id}/><b>{itemName(id,lang)} × {n}</b></div><p>+{f.nutrition} hunger / +{f.saturation} saturation{!f.edible?' per bite':''}</p>{f.note&&<p className="food-note">{f.note}</p>}<button disabled={!canEat(game,id)} title={eatReason(game,id)} onClick={()=>setGame(g=>eatStored(g,id))}>Eat one</button>{eatReason(game,id)&&eatReason(game,id)!==f.note&&<p className="food-note">{eatReason(game,id)}</p>}</article>;})}
 {!Object.keys(game.foods).length&&!Object.keys(game.pending).length&&<p className="muted">No earned food yet. Craft an edible target correctly on its first answer to earn its output.</p>}
 {Object.keys(game.remainders).length>0&&<p className="food-note">Kept containers: {Object.entries(game.remainders).map(([id,n])=>itemName(id,lang)+' × '+n).join(', ')}</p>}
 </section></>:<p className="muted">{mode==='learn'?'Build the recipe from memory, then check your work.':'Master recipes with consecutive correct reviews.'}</p>}<button className="plain wide" onClick={()=>begin()}>↻ Restart session</button></section>
 <section className="fieldnote"><span className="note-number">FIELDNOTE / 001</span><h3>{mode==='review'?'Review the recipes you’ve missed.':hard?'Find it. Then craft it.':'Build the habit.'}</h3><p>{mode==='review'?'Each session has ten different recipes. Mastered recipes return after another miss.':hard?'Search your creative inventory in the selected item language. Pick a stack, then arrange it on the workbench.':'Your inventory contains exactly what this recipe needs. Click to pick up a stack; right-click to place one.'}</p><div className="note-bottom">JAVA EDITION <span>1.16.1</span></div></section></aside></div>
 {!(mode==='review'&&finished)&&<section className="inventory-panel panel"><div className="inventory-heading"><div><p className="eyebrow">{hard?'CREATIVE INVENTORY':'YOUR INVENTORY'}</p><h3>{hard?'Find your ingredients.':'Everything you need.'}</h3></div><div className="held">{held?<><Icon id={held.id}/><span>Holding <b>{itemName(held.id,lang)} × {held.n}</b></span></>:<span>Nothing in hand</span>}</div></div>{hard&&<><label className="search"><span>⌕</span><input aria-label="Search creative inventory" placeholder={lang==='en'?'Search items…':'Søk etter gjenstander…'} value={query} onChange={e=>setQuery(e.target.value)}/><span>{lang==='en'?'Search':'Søk'}</span></label><div className="creative-items" onContextMenu={e=>e.preventDefault()}>{filtered.slice(0,itemLimit).map(id=><button key={id} title={itemName(id,lang)} disabled={gameOver} onClick={()=>{if(held){setFeedback('Place or clear the held stack before selecting another.');return;}setHeld({id,n:stackLimit(id)});}}><Icon id={id}/><span>{itemName(id,lang)}</span></button>)}{filtered.length>itemLimit&&<button onClick={()=>setItemLimit(n=>n+96)}>Show more items</button>}{!filtered.length&&<p>No items match in {lang==='en'?'English':'Norwegian'}. Try another search.</p>}</div></>}<div className="inventory-grid">{Array.from({length:Math.max(18,inventory.length)},(_,i)=>slot(inventory[i]||null,i,'inventory'))}</div><div className="inventory-help"><span><b>CLICK</b> Pick up / place</span><span><b>RIGHT-CLICK</b> Split / place one</span><span><b>DRAG</b> Distribute</span><span><b>SHIFT + ENTER</b> Place one</span></div></section>}
 <section className="learning-strip"><div><span className="small-cube">▧</span><div><h3>A stronger Recipe Book.</h3><p>Your misses take priority in Review Mode. Progress stays in this browser.</p></div></div><button onClick={()=>begin('review')}>{backlog} to review <span>→</span></button></section>
 {mode==='review'&&<section className="review-history panel"><div className="section-title"><h2>Review history</h2><span>{historyIds.length} distinct recipes</span></div><p>Latest mistakes first.</p>{historyIds.length?<div className="history-table">{historyIds.map(id=>{const p=saved.progress[id];return <article key={id} data-history-id={id}><div><b>{itemName(byId.get(id)!.output,lang)}</b><span>{p.lastMistakeAt?new Date(p.lastMistakeAt).toLocaleString():'Date unavailable'}{p.sourceMode&&` · ${p.sourceMode}`}</span></div><div><b>{p.mastered?'Mastered':'Active review'}</b><span>{p.streak} / {p.requiredReviews} consecutive correct reviews</span></div></article>;})}</div>:<p>No recipe mistakes yet.</p>}</section>}

 </>}
 <footer><span>CRAFTING FIELDNOTES <i>·</i> Made for the next run.</span><div><button onClick={()=>setHelp(true)}>Trainer rules</button><button onClick={()=>{if(confirm('Reset all recipe learning progress? Language and inventory settings will be kept.')){commit({...savedRef.current,progress:{},completedQuestions:0});begin('learn');}}}>Reset progress</button></div><span>Unofficial Minecraft trainer</span></footer>
 </main>
 {reference&&<div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-labelledby="ref-title"><button className="close" autoFocus onClick={()=>setReference(null)} aria-label="Close recipe reference">×</button><p className="eyebrow">RECIPE REFERENCE</p><h2 id="ref-title">{itemName(reference.output,lang)}</h2>{referenceView(reference)}<div className="action-row">{mode==='learn'&&<button className="primary" onClick={retry}>Retry this recipe</button>}<button onClick={()=>next()}>Next recipe</button></div></section></div>}
 {help&&<div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-labelledby="help-title"><button className="close" autoFocus onClick={()=>setHelp(false)} aria-label="Close help">×</button><p className="eyebrow">THE CRAFTER’S HANDBOOK</p><h2 id="help-title">A few rules for the run.</h2><p><b>Controls.</b> Left-click picks up, places, stacks, or swaps. Right-click picks up half or places one. With a stack held, left-drag divides it equally across eligible slots; right-drag places one in each. Touch: tap to pick up and place; turn on Place one for precision. Keyboard: Tab between slots, Enter to pick up/place, Shift+Enter to place one. Clear grid returns items to inventory.</p><p><b>Check explicitly.</b> Only Check recipe or I don’t know records an answer. One ingredient is consumed from every occupied slot after a successful craft. Output quantities follow vanilla recipes.</p>{mode==='game'&&<><p><b>Game survival model.</b> Start with {CONFIG.maxHealth} health, {CONFIG.maxHunger} hunger and {CONFIG.maxSaturation} saturation. Each miss deals {CONFIG.damage} damage, reduced by {CONFIG.armorReductionPerPoint*100}% per armor point. Iron armor provides 2/6/5/2 points. A correct target craft adds 100 points and heals {CONFIG.heal} health if hunger ≥18 and saturation ≥1, consuming 1 saturation without an additional hunger charge. Hunger drops directly by one point every five resolved Game questions, even when saturated. Retries and food actions do not count. Eating uses verified 1.16.1 nutrition/modifiers, with saturation capped at resulting hunger, then triggers the same healing check when injured. These are trainer rules, not a simulation of Minecraft combat. Health at zero ends the run.</p><p><b>Game crafting.</b> Edible target outputs crafted correctly on the first answer are awarded once. Eat one now if hungry, or store the remaining stack. Food status-effect and placed-cake limitations are labeled on the food card. Returned bowls/bottles are kept. Correctly crafted armor can be equipped in the sidebar. The normal inventory supplies the requested recipe in Easy; use creative search in Hard.</p></>}<p><b>Review.</b> Each session has ten different recipes. Previously missed recipes are favored. Three consecutive correct reviews earn mastery. A miss before mastery adds two required reviews and resets the streak. A miss on a mastered recipe in Learn or Game starts a fresh three-review cycle.</p><p><b>Sources.</b> Recipe JSON, item tags, textures, and English/Norwegian strings were extracted from the official Java 1.16.1 client and asset index. <a href="https://piston-meta.mojang.com/mc/game/version_manifest_v2.json" target="_blank" rel="noreferrer">Mojang version manifest ↗</a></p></section></div>}
 </div>;
}
export const appRoot=createRoot(document.getElementById('root')!);
appRoot.render(<App/>);

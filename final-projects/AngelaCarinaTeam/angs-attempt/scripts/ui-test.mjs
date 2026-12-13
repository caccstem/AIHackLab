import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
import {createServer as httpServer} from 'node:http';
import assert from 'node:assert/strict';
import {emptySaved,resolve} from '../src/progression.ts';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','localStorage','HTMLElement','Event','MouseEvent','KeyboardEvent'])globalThis[key]=dom.window[key];
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const server=await createServer({server:{middlewareMode:true,hmr:{server:httpServer()}},appType:'custom'});
const {act}=await import('react');
const KEY='crafting-fieldnotes-v1';let app,checks=0;
const saved=()=>JSON.parse(localStorage.getItem(KEY));
const button=text=>[...document.querySelectorAll('button')].find(e=>e.textContent.trim().includes(text));
async function click(el){assert.ok(el,'element exists');assert.equal(el.disabled,false);await act(async()=>el.dispatchEvent(new MouseEvent('click',{bubbles:true})));}
async function key(el,shift=false){assert.ok(el);await act(async()=>el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',shiftKey:shift,bubbles:true})));}
const grid=i=>document.querySelector(`[data-zone="grid"][data-index="${i}"]`),inv=i=>document.querySelector(`[data-zone="inventory"][data-index="${i}"]`);
const pointer=async(el,type,button=0,x=0,y=0)=>{await act(async()=>el.dispatchEvent(new MouseEvent(type,{bubbles:true,button,clientX:x,clientY:y})));};
async function pressSlot(el,right=false){await pointer(el,'pointerdown',right?2:0,100,120);await pointer(el,'pointerup',right?2:0,100,120);}
async function mode(name){await click([...document.querySelectorAll('.mode-tabs button')].find(e=>e.textContent.includes(name)));}
async function mount(seed=emptySaved()){
 await act(async()=>{if(app)app.appRoot.unmount();localStorage.setItem(KEY,JSON.stringify(seed));server.moduleGraph.invalidateAll();app=await server.ssrLoadModule('/src/main.tsx');});
}
async function fillEasy(){const data=await server.ssrLoadModule('/src/data.ts');const r=data.recipes.find(r=>r.id===document.querySelector('.target').dataset.recipeId);assert.ok(r);
 for(const ingredient of r.ingredients){const positions=[];for(let row=0;row<r.pattern.length;row++)for(let col=0;col<r.pattern[row].length;col++)if(r.pattern[row][col]?.[0]===ingredient.alternatives[0])positions.push(row*3+col);
 for(const position of positions){if(!document.querySelector('.held b')){const source=[...document.querySelectorAll('[data-zone="inventory"].filled')].find(el=>el.getAttribute('aria-label').includes(': '+data.itemName(ingredient.alternatives[0],saved().language)+' × '));assert.ok(source,r.id+' '+ingredient.alternatives[0]);await key(source);}await key(grid(position),true);}}
 return r;
}
async function closeReference(){await click(document.querySelector('[aria-label="Close recipe reference"]'));}
const data=await server.ssrLoadModule('/src/data.ts');
const exact=text=>[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===text);
const target=()=>document.querySelector('.target')?.dataset.recipeId;
const status=()=>document.querySelector('.feedback')?.textContent;
const advance=async()=>act(async()=>{await new Promise(r=>setTimeout(r,900));});
const noClues=()=>{
 assert.equal(document.querySelectorAll('.output,.craft-arrow').length,0);
 assert.equal(exact('Check Recipe').disabled,false);
 assert.ok(document.querySelector('.crafting-area.neutral'));
};
async function withTarget(id,modeName=null){
 const prefs=await server.ssrLoadModule('/src/preferences.ts');
 const pool=data.recipes.filter(r=>r.id!==target()&&(modeName!=='Game'||r.difficulty<=1));
 const weight=r=>modeName==='Game'?1:prefs.recipeWeight(r.output);
 const index=pool.findIndex(r=>r.id===id);
 assert.ok(index>=0,id);
 const before=pool.slice(0,index).reduce((n,r)=>n+weight(r),0);
 const total=pool.reduce((n,r)=>n+weight(r),0);
 const original=Math.random;
 Math.random=()=>(before+weight(pool[index])/2)/total;
 try{if(modeName)await mode(modeName);else await mount();}
 finally{Math.random=original;}
 assert.equal(target(),id);
}
async function search(selector,value){
 const input=document.querySelector(selector);
 await act(async()=>{
  Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value').set.call(input,value);
  input.dispatchEvent(new Event('input',{bubbles:true}));
 });
}
async function selectCategory(label,value){
 const select=document.querySelector(`select[aria-label="${label}"]`);
 assert.deepEqual([...select.options].map(option=>option.value),['',...data.creativeTabs.map(tab=>tab.id)]);
 await act(async()=>{
  select.value=value;
  select.dispatchEvent(new Event('change',{bubbles:true}));
 });
}
try{
 await withTarget('crafting_table');
 assert.equal(document.querySelectorAll('.inventory-grid .slot').length,9);
 assert.ok(exact('Reveal answer'));
 assert.deepEqual([...document.querySelectorAll('.mode-tabs button')].map(e=>e.textContent),['Learn Mode','Review Mode','Game Mode']);
 assert.equal(document.querySelector('.food-inventory'),null);
 noClues();
 await pressSlot(inv(0));await pressSlot(grid(0),true);
 assert.match(grid(0).getAttribute('aria-label'),/× 1/);
 assert.equal(grid(0).querySelector('.qty'),null);
 await pressSlot(grid(0),true);assert.equal(grid(0).querySelector('.qty').textContent,'2');
 await pressSlot(inv(1),true);
 assert.equal(inv(1).querySelector('.qty'),null);
 assert.match(inv(1).getAttribute('aria-label'),/× 1/);
 await click(button('Clear grid'));
 await click(exact('Check Recipe'));
 assert.equal(saved().progress.crafting_table.requiredReviews,5);
 await click(button('Retry this recipe'));
 await click(exact('Check Recipe'));
 assert.equal(saved().progress.crafting_table.totalMistakes,1);
 await fillEasy();
 const retry=exact('Check Recipe');
 await act(async()=>{retry.click();retry.click();});
 assert.match(status(),/Correct/);assert.equal(saved().completedQuestions,1);
 await advance();assert.notEqual(target(),'crafting_table');
 assert.equal(saved().progress.crafting_table.streak,0);
 await mode('Review');
 assert.match(document.querySelector('.workbench').textContent,/1 eligible recipe/);
 assert.equal(exact('Start Review').disabled,true);assert.equal(target(),undefined);
 assert.match(document.querySelector('.review-history').textContent,/Learn Mode/);checks++;

 const ids=data.recipes.slice(0,10).map(r=>r.id);
 let seed=emptySaved();
 for(const [i,id] of ids.entries())seed=resolve(seed,id,i%2?'learn':'game',i%2===0);
 await mount(seed);await mode('Review');
 assert.equal(target(),undefined);assert.equal(document.querySelector('.food-inventory'),null);
 await click(exact('Start Review'));
 const seen=new Set();
 for(let i=0;i<10;i++){
  noClues();
  const id=target();
  assert.ok(ids.includes(id)&&!seen.has(id));
  seen.add(id);
  if(i===0||i===9){
   await fillEasy();
   const check=exact('Check Recipe');await act(async()=>{check.click();check.click();});
   assert.match(status(),/Correct/);
   assert.equal(saved().progress[id].streak,1);
   await advance();
  }else{
   if(i===2){
    const recipe=data.recipes.find(r=>r.id===id);
    await click(exact('Recipe Book ↗'));
    await search('[aria-label="Search recipes"]',recipe.names.en);
    const details=document.querySelector(`.reference-card[data-recipe-id="${id}"]`);
    assert.ok(details);
    await act(async()=>{details.open=true;details.dispatchEvent(new Event('toggle'));});
   }else await click(exact(i===1?'Reveal answer':'I don’t know'));
   assert.ok(document.querySelector('[role="dialog"] .mini-grid'));
   assert.equal(saved().progress[id].requiredReviews,seed.progress[id].requiredReviews+2);
   assert.equal(exact('Retry this recipe'),undefined);
   await click(button('Next recipe'));
  }
 }
 assert.equal(seen.size,10);
 assert.match(document.querySelector('.workbench').textContent,/2 \/ 10 correct \(20%\)/);
 assert.equal(saved().completedQuestions,20);checks++;

 await mount({...emptySaved(),difficulty:'hard'});
 await selectCategory('Creative inventory category','building_blocks');
 await search('[aria-label="Search creative inventory"]','Iron Ingot');
 assert.equal(document.querySelectorAll('.creative-items button').length,0);
 await selectCategory('Creative inventory category','ingredients');
 assert.ok([...document.querySelectorAll('.creative-items button')].some(e=>e.title==='Iron Ingot'));
 assert.deepEqual([...document.querySelectorAll('.inventory-panel h4')].map(e=>e.textContent),['Ingredients']);
 await click(exact('Recipe Book ↗'));
 await selectCategory('Recipe Book category','ingredients');
 assert.deepEqual([...document.querySelectorAll('.book .catalog-section h3')].map(e=>e.textContent),['Ingredients']);
 await selectCategory('Recipe Book category','');
 await search('[aria-label="Search recipes"]','Blast Furnace');
 assert.ok([...document.querySelectorAll('.reference-card summary small')].some(e=>e.textContent==='Blast Furnace'));
 assert.equal(document.querySelectorAll('.vocabulary-list>div').length,11);
 assert.ok(document.querySelector('.book').textContent.includes('26.3'));checks++;

 await mount();await withTarget('cookie','Game');
 assert.equal(exact('Reveal answer'),undefined);
 noClues();await fillEasy();
 const check=exact('Check Recipe');
 await act(async()=>{check.click();check.click();});
 assert.match(status(),/Correct/);
 assert.match(document.querySelector('.pending-food').textContent,/Cookie × 8/);
 await advance();assert.notEqual(target(),'cookie');
 assert.match(document.querySelector('.pending-food').textContent,/Cookie × 8/);
 await click(exact('Store food'));assert.match(document.querySelector('.stored-food').textContent,/Cookie × 8/);
 assert.match(document.querySelector('.food-schedule').textContent,/1 resolved/);
 await mode('Learn');assert.equal(document.querySelector('.food-inventory'),null);
 await mode('Review');assert.equal(document.querySelector('.food-inventory'),null);checks++;

 console.log(`${checks} React DOM flow groups passed.`);
}finally{if(app)await act(async()=>app.appRoot.unmount());await server.close();dom.window.close();}

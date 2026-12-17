'use strict';
(()=>{
const el=id=>document.getElementById(id);
function bind(toolbar,editor){
const formats=[...toolbar.querySelectorAll('[data-note-format]')];
const inserts=[...toolbar.querySelectorAll('[data-note-insert]')];
const undo=toolbar.querySelector('[id$="notebook-undo"]'),redo=toolbar.querySelector('[id$="notebook-redo"]');
const recentLimit=24;
const validColors=values=>Array.isArray(values)
 ? [...new Set(values.filter(value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)).map(value=>value.toLowerCase()))]
 : [];

function keepSelection(event){event.preventDefault()}
function createPalette(menu){
 const command=menu.dataset.notePalette;
 const storageKey=command==='color'?'study-grove-notebook-text-colors':'study-grove-notebook-highlight-colors';
 const summary=menu.querySelector('summary'),input=menu.querySelector('input');
 const pin=menu.querySelector('[data-pin-color]'),history=menu.querySelector('.notebook-color-history');
 let palette={pinned:[],recent:[]};
 function restorePalette(){try{
  const stored=JSON.parse(localStorage.getItem(storageKey));
  palette={pinned:validColors(stored?.pinned),recent:validColors(stored?.recent).slice(0,recentLimit)};
  input.value=validColors([stored?.selected])[0]||input.value;
 }catch{}}
 restorePalette();
 menu.addEventListener('toggle',()=>{if(menu.open){restorePalette();render()}});

 function render(){
  const selected=input.value,pinned=palette.pinned.includes(selected);
  pin.setAttribute('aria-pressed',String(pinned));
  pin.textContent=pinned?'Unpin color':'Pin color';
  const offset=history.scrollLeft;
  history.replaceChildren();
  for(const color of [...palette.pinned,...palette.recent.filter(value=>!palette.pinned.includes(value))]){
   const swatch=document.createElement('button'),isPinned=palette.pinned.includes(color);
   swatch.type='button';
   swatch.className='notebook-color-swatch';
   swatch.style.setProperty('--swatch',color);
   swatch.textContent=isPinned?'★':'';
   swatch.title=isPinned?'Pinned '+color:color;
   swatch.setAttribute('aria-label','Apply '+swatch.title);
   swatch.setAttribute('aria-pressed',String(color===selected));
   swatch.onmousedown=keepSelection;
   swatch.onclick=()=>apply(color);
   history.append(swatch);
  }
  history.scrollLeft=offset;
 }
 function save(){
  try{localStorage.setItem(storageKey,JSON.stringify({...palette,selected:input.value}))}catch{}
  render();
 }
 function remember(color){
  palette.recent=[color,...palette.recent.filter(value=>value!==color)].slice(0,recentLimit);
 }
 function apply(color){
  input.value=color;
  editor?.format(command,color);
  if(!palette.pinned.includes(color))remember(color);
  save();
 }
 input.oninput=()=>menu.style.setProperty('--current-color',input.value);
 input.onchange=()=>apply(input.value);
 pin.onclick=()=>{
  const color=input.value;
  if(palette.pinned.includes(color)){
   palette.pinned=palette.pinned.filter(value=>value!==color);
   remember(color);
  }else{
   palette.pinned.push(color);
   palette.recent=palette.recent.filter(value=>value!==color);
  }
  save();
 };
 render();
 return (active,enabled)=>{
  const current=active[command];
  menu.style.setProperty('--current-color',typeof current==='string'?current:input.value);
  input.disabled=pin.disabled=!enabled;
  history.inert=!enabled;
  summary.setAttribute('aria-disabled',String(!enabled));
  if(!enabled)menu.open=false;
 };
}
const palettes=[...toolbar.querySelectorAll('[data-note-palette]')].map(createPalette);
toolbar.querySelectorAll('.notebook-tool-menu').forEach(menu=>{
 menu.querySelector('summary').addEventListener('click',event=>{
  if(event.currentTarget.getAttribute('aria-disabled')==='true')event.preventDefault();
 });
 menu.addEventListener('toggle',()=>{
  if(menu.open)for(const other of toolbar.querySelectorAll('.notebook-tool-menu[open]'))if(other!==menu)other.open=false;
 });
 menu.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&menu.open){
   event.preventDefault();
   menu.open=false;
   menu.querySelector('summary').focus();
  }
 });
 document.addEventListener('click',event=>{if(!menu.contains(event.target))menu.open=false});
});
for(const button of [...formats,...inserts,undo,redo])button.onmousedown=keepSelection;
for(const button of formats)button.onclick=()=>editor?.format(button.dataset.noteFormat,button.dataset.noteValue);
for(const button of inserts)button.onclick=()=>editor?.insert(button.dataset.noteInsert);
undo.onclick=()=>editor?.undo();
redo.onclick=()=>editor?.redo();

const mac=/Mac/i.test(navigator.platform),modifier=mac?'Meta':'Control';
for(const [button,key] of [
 ...formats.filter(button=>['bold','italic','underline'].includes(button.dataset.noteFormat))
  .map(button=>[button,button.dataset.noteFormat[0].toUpperCase()]),
 [undo,'Z'],[redo,/Win/i.test(navigator.platform)?'Y':'Shift+Z']
]){
 if(button.hasAttribute('aria-keyshortcuts'))continue;
 button.setAttribute('aria-keyshortcuts',modifier+'+'+key);
 button.dataset.tooltip+=' ('+(mac?'⌘':'Ctrl')+' + '+key.replaceAll('+',' + ')+')';
}
function update(active,enabled){
 for(const button of formats){
  const {noteFormat,noteValue}=button.dataset,value=active[noteFormat];
  const pressed=noteValue===undefined?value===true:
   value===noteValue||(noteValue==='unchecked'&&value==='checked')||
   (Array.isArray(value)&&value.every(item=>item===noteValue||(noteValue==='unchecked'&&item==='checked')));
  button.setAttribute('aria-pressed',String(pressed));
 }
 for(const control of [...formats,...inserts,undo,redo])control.disabled=!enabled;
 for(const updatePalette of palettes)updatePalette(active,enabled);
}
if(editor)editor.onFormatsChange(update);
else update({},false);
}
window.bindStudyNotebookTools=bind;
bind(el('notebook-toolbar'),window.studyNotebookRich);
})();

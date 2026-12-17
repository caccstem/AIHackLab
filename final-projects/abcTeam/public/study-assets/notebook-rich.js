'use strict';
(()=>{
const color=value=>typeof value==='string'&&/^(#[0-9a-f]{3,8}|rgba?\([\d.,%\s]+\)|black|white|red|green|blue|yellow|transparent)$/i.test(value);
function cleanDelta(value){const ops=[];for(const op of Array.isArray(value?.ops)?value.ops:[]){if(typeof op?.insert!=='string')continue;const attributes={};for(const key of ['bold','italic','underline','strike'])if(op.attributes?.[key]===true)attributes[key]=true;for(const key of ['color','background'])if(color(op.attributes?.[key]))attributes[key]=op.attributes[key];if(['bullet','ordered','checked','unchecked'].includes(op.attributes?.list))attributes.list=op.attributes.list;if(Number.isInteger(op.attributes?.indent)&&op.attributes.indent>=0&&op.attributes.indent<=8)attributes.indent=op.attributes.indent;if(Number.isInteger(op.attributes?.header)&&op.attributes.header>=1&&op.attributes.header<=4)attributes.header=op.attributes.header;ops.push(Object.keys(attributes).length?{insert:op.insert,attributes}:{insert:op.insert})}if(!ops.length||!ops.at(-1).insert.endsWith('\n'))ops.push({insert:'\n'});return{ops}}
function fromHeadings(text){
 const ops=[];
 for(const line of text.split('\n')){
  const heading=/^(#{1,6})\s+(.+)$/.exec(line);
  if(heading)ops.push({insert:heading[2]},{insert:'\n',attributes:{header:Math.min(4,heading[1].length)}});
  else ops.push({insert:line+'\n'});
 }
 return {ops};
}
function toHeadings(value){
 const lines=[];
 let body='';
 for(const op of cleanDelta(value).ops){
  const parts=op.insert.split('\n');
  for(let index=0;index<parts.length-1;index++){
   body+=parts[index];
   const level=op.attributes?.header;
   lines.push(level&&body.trim()?'#'.repeat(level)+' '+body:body);
   body='';
  }
  body+=parts.at(-1);
 }
 return lines.join('\n');
}
function create(element,onChange,{headings=false,label='Study notes'}={}){
 if(!window.Quill)return null;
 const quill=new window.Quill(element,{theme:null,formats:['bold','italic','underline','strike','color','background','list','indent',...(headings?['header']:[])],modules:{toolbar:false,history:{userOnly:true}}});
 quill.root.setAttribute('role','textbox');
 quill.root.setAttribute('aria-label',label);
 quill.root.setAttribute('aria-multiline','true');
 quill.root.setAttribute('dir','auto');
 quill.root.setAttribute('spellcheck','true');
 let range={index:0,length:0},enabled=true;
 const listeners=new Set();
 function formats(){
  const current=quill.getSelection?.()||range;
  const result=quill.getFormat(current);
  // At a collapsed selection Quill stores pending inline styles on its cursor blot.
  const selection=quill.selection,cursor=selection?.cursor;
  if(cursor?.parent&&selection.getNativeRange()?.start.node===cursor.textNode){
   for(const key of ['bold','italic','underline','strike','color','background'])delete result[key];
   for(let blot=cursor.parent;blot.statics.scope===window.Quill.import('parchment').Scope.INLINE_BLOT;blot=blot.parent){
    Object.assign(result,blot.formats?.());
   }
  }
  return result;
 }
 const update=()=>{const active=formats();for(const notify of listeners)notify(active,enabled)};
 quill.on('editor-change',(event,value)=>{
  if(event==='selection-change'&&value)range=value;
  if(event==='selection-change'||event==='text-change')update();
 });
 quill.root.addEventListener?.('keyup',update);
 quill.on('text-change',()=>onChange());
 function restore(){
  quill.focus({preventScroll:true});
  const max=Math.max(0,quill.getLength()-1),index=Math.min(range.index,max),length=Math.min(range.length,max-index);
  const current=quill.getSelection?.();
  if(current?.index!==index||current?.length!==length)quill.setSelection(index,length,'silent');
  return {index,length};
 }
 return {
  onFormatsChange(callback){listeners.add(callback);callback(formats(),enabled)},
  enable(value){enabled=value;quill.enable(value);update()},
  load(value,text){
   quill.setContents(value?cleanDelta(value):{ops:[{insert:String(text||'')+'\n'}]},'silent');
   quill.history.clear();
   range={index:0,length:0};
   if(quill.hasFocus?.())quill.setSelection(0,0,'silent');
   update();
  },
  text(){return quill.getText().replace(/\n$/,'')},
  delta(){return cleanDelta(quill.getContents())},
  takeOverflow(){
   const root=quill.root,height=root.clientHeight;
   if(!height)return null;
   const rect=root.getBoundingClientRect(),scale=rect.height/height;
   const style=getComputedStyle(root),lineHeight=parseFloat(style.lineHeight)*scale;
   const limit=rect.bottom-parseFloat(style.paddingBottom)*scale;
   const containerTop=element.getBoundingClientRect().top;
   const end=quill.getLength()-1,text=quill.getText();
   function fits(index){
    const [line]=quill.getLine(index);
    const top=line.domNode.getBoundingClientRect().top;
    const bounds=quill.getBounds(index,text[index]==='\n'?0:1);
    const row=bounds?Math.max(0,Math.floor((containerTop+bounds.top+bounds.height/2-top)/lineHeight)):0;
    return top+(row+1)*lineHeight<=limit+0.5;
   }
   if(fits(end))return null;
   let first=0,last=end;
   while(first<last){
    const middle=Math.floor((first+last)/2);
    if(fits(middle))first=middle+1;
    else last=middle;
   }
   if(first===0||first>end)return null;
   // Quill offsets use UTF-16. Keep a surrogate pair together at a wrapped boundary.
   if(/[\uDC00-\uDFFF]/.test(text[first]))first--;
   if(first===0)return null;
   const selection=quill.getSelection()||range;
   const contents=quill.getContents();
   const tail=contents.slice(first);
   let head=contents.slice(0,first);
   if(text[first-1]!=='\n'){
    const [line,offset]=quill.getLine(first);
    head=head.concat(contents.slice(first-offset+line.length()-1,first-offset+line.length()));
   }
   quill.setContents(head,'silent');
   quill.history.clear();
   return {delta:tail,index:Math.max(0,selection.index-first)};
  },
  prepend(delta){
   const content=quill.getContents();
   if(delta.length()===1&&content.length()>1)return;
   // Reuse the blank page's placeholder newline or keep the next page's existing content.
   quill.setContents(content.length()===1?delta:delta.concat(content),'silent');
  },
  focus(index){
   if(index!==undefined)range={index,length:0};
   restore();
  },
  format(command,value){
   restore();
   const old=formats();
   const checkedList=value==='unchecked'&&old.list==='checked';
   const next=value===undefined?!old[command]:command==='list'&&(old.list===value||checkedList)?false:value;
   quill.format(command,next,'user');
   update();
  },
  insert(text){
   const value=restore();
   quill.insertText(value.index,text,'user');
   quill.setSelection(value.index+text.length,0,'silent');
  },
  undo(){restore();quill.history.undo();update()},
  redo(){restore();quill.history.redo();update()}
 };
}
window.StudyNotebookEditor={cleanDelta,create,fromHeadings,toHeadings};
})();

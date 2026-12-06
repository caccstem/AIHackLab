'use strict';
(()=>{
const papers=['blank','wide','college','dotted','grid'],covers=['sage','lavender','rose','sky','red','orange'];
function validFile(file){return file&&typeof file.id==='string'&&/^[a-f0-9-]{36}$/.test(file.id)&&['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type)&&typeof file.name==='string'}
function style(old={}){const savedPaper=old.paper==='lined'?'college':old.paper,drawing=Array.isArray(old.drawing)?old.drawing.slice(0,500).map(stroke=>({color:/^#[0-9a-f]{6}$/i.test(stroke?.color||'')?stroke.color:'#315e4a',size:Number(stroke?.size)>=1&&Number(stroke?.size)<=12?Number(stroke.size):3,points:Array.isArray(stroke?.points)?stroke.points.slice(0,2000).filter(point=>Array.isArray(point)&&point.length===2&&point.every(value=>Number.isFinite(value)&&value>=0&&value<=10000)):[]})).filter(stroke=>stroke.points.length>1):[];return{paper:papers.includes(savedPaper)?savedPaper:'college',cover:covers.includes(old.cover)?old.cover:'sage',title:typeof old.title==='string'?old.title.slice(0,60):'',coverFile:validFile(old.coverFile)&&old.coverFile.type.startsWith('image/')?old.coverFile:null,files:Array.isArray(old.files)?old.files.filter(validFile).slice(0,20):[],drawing}}
const systemFamilies={Arial:'Sans Serif','Arial Black':'Sans Serif','Arial Narrow':'Sans Serif',Calibri:'Sans Serif',Cambria:'Serif','Times New Roman':'Serif',Georgia:'Serif',Garamond:'Serif',Verdana:'Sans Serif',Tahoma:'Sans Serif','Courier New':'Monospace','Trebuchet MS':'Sans Serif','Comic Sans MS':'Handwriting',Impact:'Display'};
const systemFonts=new Set(Object.keys(systemFamilies)),fontMetadata=new Map();
for(const [family,category,variant]of window.STUDY_FONT_CATALOG||[])fontMetadata.set(family,{category,variant,system:false});
for(const [family,category]of Object.entries(systemFamilies))if(!fontMetadata.has(family))fontMetadata.set(family,{category,variant:'400',system:true});
const fallback=category=>category==='Serif'?'serif':category==='Monospace'?'monospace':category==='Handwriting'?'cursive':'sans-serif';
const fonts=Object.fromEntries([...fontMetadata].map(([family,data])=>[family,JSON.stringify(family)+', '+fallback(data.category)]));
const fontNames=Object.keys(fonts).sort((a,b)=>a.localeCompare(b));
const loadedFonts=new Map();
function ensurePages(section){if(!Array.isArray(section.pages)||!section.pages.length)section.pages=[typeof section.notes==='string'?section.notes:''];else section.pages=section.pages.map(page=>typeof page==='string'?page:'');section.pageIndex=Number.isSafeInteger(section.pageIndex)?Math.max(0,Math.min(section.pages.length-1,section.pageIndex)):0;section.notes=section.pages[0];if(!Array.isArray(section.pageDrawings))section.pageDrawings=[];if(!Array.isArray(section.pageObjects))section.pageObjects=[]}
function newSection(name='My notes'){return{id:crypto.randomUUID(),name,notes:'',style:style()}}
// Keep existing sections, text, uploads and decoration in the first notebook.
if(!Array.isArray(state.notebooks)||!state.notebooks.length)state.notebooks=[{id:'original-notebook',name:'My notebook',font:'Georgia',sections:Array.isArray(state.notebookSections)&&state.notebookSections.length?state.notebookSections:[{id:'original',name:'My notes',notes:state.notes||'',style:style(state.notebookStyle)}],activeSection:state.notebookActiveSection}];
const notebooks=state.notebooks,savedView=state.notebookView||{};
for(const notebook of notebooks){notebook.name=String(notebook.name||'Untitled notebook').slice(0,60);notebook.font=Object.hasOwn(fonts,notebook.font)?notebook.font:'Georgia';if(!Array.isArray(notebook.sections)||!notebook.sections.length)notebook.sections=[newSection()];for(const section of notebook.sections){section.style=style(section.style);section.name=String(section.name||'Untitled').slice(0,24);section.notes=typeof section.notes==='string'?section.notes:'';ensurePages(section)}notebook.layout=['pdf','notebook','endless'].includes(notebook.layout)?notebook.layout:(['pdf','notebook','endless'].includes(savedView.layout)?savedView.layout:'notebook');notebook.pageView=notebook.pageView==='two'?'two':'one';notebook.tool=notebook.tool==='draw'?'draw':'type';notebook.paper=papers.includes(notebook.paper)?notebook.paper:notebook.sections[0].style.paper;notebook.board=notebook.board&&Number(notebook.board.width)>=1200&&Number(notebook.board.height)>=900?notebook.board:{width:2400,height:1600};notebook.owner=typeof notebook.owner==='string'?notebook.owner:'me';notebook.lastOpened=Number.isFinite(notebook.lastOpened)?notebook.lastOpened:Date.now();notebook.sharedWith=Array.isArray(notebook.sharedWith)?notebook.sharedWith.map(value=>typeof value==='string'?{username:value,role:'viewer'}:value).filter(value=>value&&/^[A-Za-z0-9_]{3,24}$/.test(value.username)&&['viewer','commenter','editor'].includes(value.role)).slice(0,50):[]}
let currentNotebook=notebooks.find(n=>n.id===state.activeNotebook)||notebooks[0],sections=currentNotebook.sections;
let active=sections.find(s=>s.id===currentNotebook.activeSection)||sections[0],design=active.style;
delete state.notebookSections;delete state.notebookActiveSection;
const el=id=>document.querySelector('#'+id),book=el('note-book'),cover=el('note-cover'),title=el('note-title'),tray=el('note-stickers'),editor=el('notebook'),tabs=el('notebook-tabs'),name=el('note-section-name');
const rich=window.StudyNotebookEditor?.create(editor,()=>{storePage();resizeEditor();paginateIfNeeded();persist()});window.studyNotebookRich=rich;
function loadPage(){if(rich)rich.load(active.pageDeltas?.[active.pageIndex],active.pages[active.pageIndex]);else editor.value=active.pages[active.pageIndex];editor.scrollTop=0}
function storePage(){active.pages[active.pageIndex]=rich?rich.text():editor.value;active.notes=active.pages[0];if(rich){if(!Array.isArray(active.pageDeltas))active.pageDeltas=[];active.pageDeltas[active.pageIndex]=rich.delta()}}

const toolbar=el('notebook-toolbar'),pages=el('note-pages'),pageShell=document.createElement('div'),pageStage=document.createElement('div'),pageViewport=document.createElement('div'),zoomTools=document.createElement('div'),viewTools=document.createElement('div');
pageShell.className='notebook-page-shell';pageStage.className='notebook-page-stage';pageViewport.className='notebook-page-viewport';zoomTools.className='notebook-zoom-tools';viewTools.className='notebook-view-tools';
zoomTools.setAttribute('role','toolbar');zoomTools.setAttribute('aria-label','Notebook page zoom');
zoomTools.innerHTML='<span class="notebook-view-label">View</span><button type="button" data-zoom="out" aria-label="Zoom out" title="Zoom out">−</button><input id="notebook-zoom" type="range" min="25" max="200" step="5" value="100" aria-label="Notebook zoom"><button type="button" data-zoom="in" aria-label="Zoom in" title="Zoom in">+</button><button type="button" data-zoom="reset" aria-label="Reset zoom to 100%"><output id="notebook-zoom-level" aria-live="polite">100%</output></button><button type="button" data-fit="width">Fit to width</button><button type="button" data-fit="height">Fit to height</button>';
viewTools.innerHTML='<fieldset><legend>Notebook mode</legend><button type="button" data-tool="type">Write</button><button type="button" data-tool="draw">Draw</button></fieldset><label class="draw-control">Tool<select id="notebook-draw-tool"><option value="pen">Pen</option><option value="highlighter">Highlighter</option><option value="smart">Smart drawing</option><option value="eraser">Eraser</option><option value="precision-eraser">Precision eraser</option><option value="lasso">Lasso select</option><option value="shape">Shape</option><option value="sticky">Sticky note</option><option value="text">Text box</option></select></label><label class="draw-control">Shape<select id="notebook-shape"><option value="line">Line</option><option value="arrow">Arrow</option><option value="double-arrow">Double arrow</option><option value="rectangle">Rectangle</option><option value="rounded">Rounded rectangle</option><option value="ellipse">Oval</option><option value="diamond">Rhombus / decision</option><option value="triangle">Triangle</option><option value="divider">Divider</option><option value="parallelogram">Parallelogram</option><option value="hexagon">Hexagon</option><option value="cylinder">Cylinder</option><option value="document">Document</option><option value="cloud">Cloud</option></select></label><button type="button" class="draw-control" id="notebook-use-shape" aria-pressed="false">Use shape</button><label id="notebook-drawing-ink-label" class="draw-control">Color <input id="notebook-drawing-ink" type="color" value="#315e4a"></label><label id="notebook-pen-label" class="draw-control">Size <input id="notebook-pen-size" type="range" min="1" max="30" value="3"></label><label class="draw-control">Sticky color<select id="notebook-sticky-color"><option value="#fff3a6">Yellow</option><option value="#ffd1dc">Pink</option><option value="#cce8ff">Blue</option><option value="#d5f5d0">Green</option><option value="#e4d5ff">Purple</option></select></label><button type="button" class="draw-control" id="notebook-undo-drawing">Undo</button><button type="button" class="draw-control" id="notebook-clear-drawing">Clear page</button><div id="notebook-pdf-tools"><button type="button" id="notebook-add-page">Add page</button><button type="button" id="notebook-delete-page">Delete page</button><button type="button" id="notebook-move-page-up">Move up</button><button type="button" id="notebook-move-page-down">Move down</button><button type="button" id="notebook-page-overview">Overview</button></div><div class="notebook-page-turn"><button type="button" id="notebook-previous-page">← Previous</button><span id="notebook-page-number" aria-live="polite"></span><button type="button" id="notebook-next-page">Next →</button></div>';
const createDialog=document.createElement('dialog');createDialog.className='notebook-create-dialog';createDialog.innerHTML='<form method="dialog"><h3>Create a notebook</h3><p>These page settings are permanent for this notebook.</p><label>Name<input id="new-notebook-name" maxlength="60" required value="New notebook"></label><label>Layout<select id="new-notebook-layout"><option value="notebook">Notebook</option><option value="pdf">PDF pages</option><option value="endless">Endless</option></select></label><label id="new-notebook-page-view-label">Page view<select id="new-notebook-page-view"><option value="one">One page</option><option value="two">Two pages</option></select></label><label>Work mode<select id="new-notebook-tool"><option value="type">Write</option><option value="draw">Draw / whiteboard</option></select></label><label>Paper<select id="new-notebook-paper"><option value="blank">Blank</option><option value="college">Lined · college ruled</option><option value="wide">Lined · wide ruled</option><option value="grid">Grid / graph</option><option value="dotted">Dotted</option></select></label><div><button type="button" id="new-notebook-cancel">Cancel</button><button type="submit" class="primary" value="create">Create notebook</button></div></form>';document.body.append?.(createDialog);
const shareDialog=document.createElement('dialog');shareDialog.className='notebook-share-dialog';shareDialog.innerHTML='<form><header><div><h3>Share notebook</h3><p id="notebook-share-name"></p></div><button type="button" id="notebook-share-close" aria-label="Close">×</button></header><div class="notebook-share-add"><label>Username<input id="notebook-share-username" maxlength="24" placeholder="username" autocomplete="off"></label><label>Access<select id="notebook-share-role"><option value="editor">Editor</option><option value="commenter">Commenter</option><option value="viewer">Viewer</option></select></label><button type="submit">Share</button></div><p class="muted">Editors can change content. Commenters can leave feedback. Viewers can only read.</p><div id="notebook-share-people"></div><p id="notebook-share-status" role="status"></p></form>';document.body.append?.(shareDialog);
pages.before(viewTools);pages.before(zoomTools);pages.before(pageViewport);pageViewport.append(pageShell);pageShell.append(pageStage);pageStage.append(pages);
let pageZoom=1,fitMode=null;
const isEndlessWriting=()=>pageViewport.dataset.layout==='endless'&&pageViewport.dataset.tool==='type';
function setPageZoom(value,mode=null){if(!Number.isFinite(value))return;pageZoom=Math.round(Math.min(2,Math.max(.25,value))*1000)/1000;fitMode=mode;pageStage.style.transform='scale('+pageZoom+')';pageStage.style.setProperty('--notebook-page-zoom',String(pageZoom));pageShell.style.width=isEndlessWriting()?'100%':pageStage.scrollWidth*pageZoom+'px';pageShell.style.height=pageStage.scrollHeight*pageZoom+'px';const percent=Math.round(pageZoom*100);el('notebook-zoom').value=String(percent);el('notebook-zoom-level').value=percent+'%';el('notebook-zoom-level').textContent=el('notebook-zoom-level').value;zoomTools.querySelector('[data-zoom="out"]').disabled=pageZoom<=.25;zoomTools.querySelector('[data-zoom="in"]').disabled=pageZoom>=2;for(const button of zoomTools.querySelectorAll('[data-fit]')){const selected=button.dataset.fit===mode;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected))}}
function fitPage(mode){if(pages.hidden)return;const width=pageViewport.clientWidth-32,height=pageViewport.clientHeight-32,naturalWidth=Math.max(pageStage.scrollWidth,816),naturalHeight=Math.max(pageStage.scrollHeight,900);setPageZoom(mode==='width'?(isEndlessWriting()?1:width/naturalWidth):height/naturalHeight,mode);pageViewport.scrollTo({top:0,left:0,behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
zoomTools.onclick=event=>{const button=event.target.closest('button');if(!button)return;if(button.dataset.zoom==='in'||button.dataset.zoom==='out')setPageZoom(pageZoom+(button.dataset.zoom==='in'?.1:-.1));if(button.dataset.zoom==='reset')setPageZoom(1);if(button.dataset.fit)fitPage(button.dataset.fit)};
el('notebook-zoom').oninput=()=>setPageZoom(Number(el('notebook-zoom').value)/100);
window.addEventListener('resize',()=>{if(fitMode)fitPage(fitMode)});if(window.ResizeObserver)new window.ResizeObserver(()=>{if(!pages.hidden)setPageZoom(pageZoom,fitMode)}).observe(pageStage);
const view={layout:currentNotebook.layout,pageView:currentNotebook.pageView,tool:currentNotebook.tool,drawTool:'pen',shape:'line',ink:/^#[0-9a-f]{6}$/i.test(savedView.ink||'')?savedView.ink:'#315e4a',pen:Number(savedView.pen)>=1&&Number(savedView.pen)<=30?Number(savedView.pen):3};
const editorSurface=document.createElement('div'),drawingCanvas=document.createElement('canvas'),objectLayer=document.createElement('div');
editorSurface.className='notebook-editor-surface';drawingCanvas.className='notebook-drawing-canvas';objectLayer.className='notebook-object-layer';drawingCanvas.setAttribute('aria-label','Notebook drawing surface');drawingCanvas.setAttribute('role','img');editor.before?.(editorSurface);editorSurface.append(editor,drawingCanvas,objectLayer);
function saveView(){state.notebookView={...view};persist()}
function resizeEditor(){if(view.layout!=='endless'||view.tool==='draw')return;const content=editor.querySelector?.('.ql-editor')||editor;const height=Math.max(560,content.scrollHeight+40)+'px';
 if(editor.style.height===height)return;
 editor.style.height=height;
 requestAnimationFrame(()=>{renderDrawing();renderObjects();setPageZoom(pageZoom,fitMode)})}
let paginationPending=false,composing=false;
function paginateIfNeeded(){
 if(!rich||paginationPending||composing||pages.hidden||view.layout==='endless'||view.tool!=='type')return;
 const section=active,page=active.pageIndex;
 paginationPending=true;
 requestAnimationFrame(()=>{
  paginationPending=false;
  if(composing||pages.hidden||active!==section||active.pageIndex!==page)return;
  const overflow=rich.takeOverflow?.();
  if(!overflow)return;
  turnPage(1,overflow);
  paginateIfNeeded();
 });
}
editor.addEventListener?.('compositionstart',()=>{composing=true});
editor.addEventListener?.('compositionend',()=>{composing=false;paginateIfNeeded()});
function canvasPoint(event){const rect=drawingCanvas.getBoundingClientRect();return[(event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height]}
function drawing(){if(!Array.isArray(active.pageDrawings)){active.pageDrawings=[design.drawing||[]];design.drawing=[]}return active.pageDrawings[active.pageIndex]||(active.pageDrawings[active.pageIndex]=[])}
function setDrawing(value){drawing();active.pageDrawings[active.pageIndex]=value}
function objects(){return active.pageObjects[active.pageIndex]||(active.pageObjects[active.pageIndex]=[])}
function renderObjects(){objectLayer.replaceChildren();for(const item of objects()){const box=document.createElement('div');box.className='notebook-object '+item.type;box.contentEditable='true';box.spellcheck=true;box.textContent=item.text||'';box.style.cssText='left:'+item.x*100+'%;top:'+item.y*100+'%;width:'+item.w*100+'%;height:'+item.h*100+'%;--object-color:'+(item.color||'#fff3a6');box.oninput=()=>{item.text=box.textContent.slice(0,4000);persist()};box.onpointerup=()=>{const parent=objectLayer.getBoundingClientRect(),rect=box.getBoundingClientRect();item.x=(rect.left-parent.left)/parent.width;item.y=(rect.top-parent.top)/parent.height;item.w=rect.width/parent.width;item.h=rect.height/parent.height;persist()};objectLayer.append(box)}}
function drawArrow(context,a,b,size,reverse=false){const angle=Math.atan2(b[1]-a[1],b[0]-a[0]),tip=reverse?a:b,direction=reverse?angle:angle+Math.PI,length=Math.max(10,size*4);context.moveTo(tip[0],tip[1]);context.lineTo(tip[0]+Math.cos(direction-.5)*length,tip[1]+Math.sin(direction-.5)*length);context.moveTo(tip[0],tip[1]);context.lineTo(tip[0]+Math.cos(direction+.5)*length,tip[1]+Math.sin(direction+.5)*length)}
function drawBoundedShape(context,shape,a,b){
 const left=Math.min(a[0],b[0]),top=Math.min(a[1],b[1]);
 const width=Math.abs(b[0]-a[0]),height=Math.abs(b[1]-a[1]);
 const right=left+width,bottom=top+height;
 const polygons={
  parallelogram:[[.25,0],[1,0],[.75,1],[0,1]],
  hexagon:[[.25,0],[.75,0],[1,.5],[.75,1],[.25,1],[0,.5]]
 };
 if(Object.hasOwn(polygons,shape)){
  polygons[shape].forEach(([x,y],index)=>{
   if(index)context.lineTo(left+x*width,top+y*height);
   else context.moveTo(left+x*width,top+y*height);
  });
  context.closePath();
 }else if(shape==='rounded'){
  context.roundRect(left,top,width,height,Math.min(width,height)*.2);
 }else if(shape==='cylinder'){
  const rx=width/2,ry=height*.15,cx=left+rx;
  context.ellipse(cx,top+ry,rx,ry,0,0,Math.PI*2);
  context.moveTo(right,top+ry);
  context.lineTo(right,bottom-ry);
  context.ellipse(cx,bottom-ry,rx,ry,0,0,Math.PI);
  context.lineTo(left,top+ry);
 }else if(shape==='document'){
  context.moveTo(left,top);
  context.lineTo(right,top);
  context.lineTo(right,top+height*.85);
  context.bezierCurveTo(left+width*.65,top+height*.65,left+width*.35,bottom,left,top+height*.92);
  context.closePath();
 }else if(shape==='cloud'){
  context.moveTo(left+width*.2,top+height*.9);
  context.bezierCurveTo(left,top+height*.9,left,top+height*.35,left+width*.25,top+height*.35);
  context.bezierCurveTo(left+width*.3,top,left+width*.7,top,left+width*.75,top+height*.35);
  context.bezierCurveTo(right,top+height*.35,right,top+height*.9,left+width*.8,top+height*.9);
  context.closePath();
 }else{
  context.rect(left,top,width,height);
 }
}
function renderDrawing(){const rect=editorSurface.getBoundingClientRect(),width=editorSurface.clientWidth||rect.width/pageZoom,height=editorSurface.clientHeight||rect.height/pageZoom,ratio=Math.min(2,window.devicePixelRatio||1);if(!width||!height)return;const pixelWidth=Math.round(width*ratio),pixelHeight=Math.round(height*ratio);if(drawingCanvas.width!==pixelWidth)drawingCanvas.width=pixelWidth;if(drawingCanvas.height!==pixelHeight)drawingCanvas.height=pixelHeight;const context=drawingCanvas.getContext('2d');if(!context)return;context.setTransform(ratio,0,0,ratio,0,0);context.clearRect(0,0,width,height);context.lineCap='round';context.lineJoin='round';for(const stroke of drawing()){const points=stroke.points||[];if(points.length<2)continue;const p=points.map(point=>[point[0]*width,point[1]*height]),a=p[0],b=p[p.length-1];context.beginPath();context.globalAlpha=stroke.kind==='highlighter'?.35:1;context.strokeStyle=stroke.selected?'#1976d2':(stroke.color||'#315e4a');context.setLineDash(stroke.selected?[8,5]:[]);context.lineWidth=(stroke.size||3)*(stroke.kind==='highlighter'?3:1);if(!stroke.shape)points.forEach((point,index)=>{const x=point[0]*width,y=point[1]*height;if(index)context.lineTo(x,y);else context.moveTo(x,y)});else if(stroke.shape==='ellipse'){context.ellipse((a[0]+b[0])/2,(a[1]+b[1])/2,Math.abs(b[0]-a[0])/2,Math.abs(b[1]-a[1])/2,0,0,Math.PI*2)}else if(stroke.shape==='triangle'){context.moveTo((a[0]+b[0])/2,a[1]);context.lineTo(b[0],b[1]);context.lineTo(a[0],b[1]);context.closePath()}else if(stroke.shape==='diamond'){context.moveTo((a[0]+b[0])/2,a[1]);context.lineTo(b[0],(a[1]+b[1])/2);context.lineTo((a[0]+b[0])/2,b[1]);context.lineTo(a[0],(a[1]+b[1])/2);context.closePath()}else if(['line','arrow','double-arrow','divider'].includes(stroke.shape)){context.moveTo(a[0],a[1]);context.lineTo(b[0],b[1]);if(stroke.shape.includes('arrow'))drawArrow(context,a,b,stroke.size||3);if(stroke.shape==='double-arrow')drawArrow(context,a,b,stroke.size||3,true)}else drawBoundedShape(context,stroke.shape,a,b);context.stroke();context.globalAlpha=1;context.setLineDash([])}}
let drawingPending=false;
let currentStroke=null;
drawingCanvas.onpointerdown=event=>{if(view.tool!=='draw'||currentStroke||event.button>0||drawing().length>=500)return;const point=canvasPoint(event);if(!point.every(value=>value>=0&&value<=1))return;if(view.drawTool==='sticky'||view.drawTool==='text'){objects().push({type:view.drawTool,x:point[0],y:point[1],w:.24,h:.16,text:'',color:el('notebook-sticky-color').value});renderObjects();objectLayer.lastElementChild?.focus();persist();return}if(view.drawTool.includes('eraser')){const radius=view.drawTool==='precision-eraser'?.025:.07;setDrawing(drawing().filter(stroke=>!(stroke.points||[]).some(p=>Math.hypot(p[0]-point[0],p[1]-point[1])<radius)));renderDrawing();persist();return}drawingCanvas.setPointerCapture(event.pointerId);currentStroke={kind:view.drawTool,color:view.ink,size:view.pen,shape:view.drawTool==='shape'?view.shape:null,points:[point,point]};drawing().push(currentStroke);renderDrawing()};
drawingCanvas.onpointermove=event=>{if(!currentStroke||!drawingCanvas.hasPointerCapture(event.pointerId))return;const point=canvasPoint(event);if(currentStroke.shape)currentStroke.points[1]=point;else if(currentStroke.points.length<2000)currentStroke.points.push(point);if(!drawingPending){drawingPending=true;requestAnimationFrame(()=>{drawingPending=false;renderDrawing()})}};
drawingCanvas.onpointerup=drawingCanvas.onpointercancel=event=>{if(!currentStroke||!drawingCanvas.hasPointerCapture(event.pointerId))return;
if(currentStroke.shape&&event.type!=='pointercancel')currentStroke.points[1]=canvasPoint(event);
const [start,end]=currentStroke.points;
if(event.type==='pointercancel'||(currentStroke.shape&&start[0]===end[0]&&start[1]===end[1])){
 drawing().pop();
 currentStroke=null;
 drawingCanvas.releasePointerCapture(event.pointerId);
 renderDrawing();
 return;
}
if(currentStroke.kind==='smart'&&currentStroke.points.length>2){currentStroke.shape='line';currentStroke.points=[currentStroke.points[0],currentStroke.points.at(-1)]}if(currentStroke.kind==='lasso'){const xs=currentStroke.points.map(p=>p[0]),ys=currentStroke.points.map(p=>p[1]),bounds=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];drawing().pop();for(const stroke of drawing()){stroke.selected=(stroke.points||[]).some(p=>p[0]>=bounds[0]&&p[0]<=bounds[2]&&p[1]>=bounds[1]&&p[1]<=bounds[3])}}else if(currentStroke.points.length<2)drawing().pop();currentStroke=null;if(drawingCanvas.hasPointerCapture(event.pointerId))drawingCanvas.releasePointerCapture(event.pointerId);renderDrawing();persist()};
function showPage(index){storePage();active.pageIndex=Math.max(0,Math.min(active.pages.length-1,index));loadPage();drawPageNavigation();renderPages();persist()}
function previewPage(index){const article=document.createElement('article');article.className='notebook-page-preview';article.dataset.paper=design.paper;article.dataset.cover=design.cover;article.tabIndex=0;article.setAttribute('role','button');article.setAttribute('aria-label','Open page '+(index+1));const heading=document.createElement('h3');heading.textContent=(design.title.trim()||active.name)+' · Page '+(index+1);const copy=document.createElement('div');copy.className='notebook-preview-copy';copy.textContent=active.pages[index]||'Blank page';article.append(heading,copy);article.onclick=()=>showPage(index);article.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();showPage(index)}};return article}
let pageOverview=false;
function renderPages(){pageStage.replaceChildren();for(const preview of pages.querySelectorAll(':scope > .notebook-page-preview'))preview.remove();pages.dataset.layout=view.layout;pages.dataset.pageView=view.pageView;if(view.layout==='pdf'){pageStage.className='notebook-page-stage pdf-pages'+(pageOverview?' page-overview':'');active.pages.forEach((page,index)=>{pageStage.append(!pageOverview&&index===active.pageIndex?pages:previewPage(index))})}else{pageStage.className='notebook-page-stage';pageStage.append(pages);if(view.layout==='notebook'&&view.pageView==='two'){const spreadStart=Math.floor(active.pageIndex/2)*2,companion=active.pageIndex===spreadStart?spreadStart+1:spreadStart;if(companion<active.pages.length)pages.append(previewPage(companion));else{const blank=previewPage(active.pages.length);blank.classList.add('blank-page');blank.querySelector('.notebook-preview-copy').textContent='Blank page · click Next to add it';blank.onclick=()=>turnPage(1);pages.append(blank)}}}el('notebook-page-number').textContent='Page '+(active.pageIndex+1)+' of '+active.pages.length;el('notebook-previous-page').disabled=active.pageIndex===0;el('notebook-next-page').disabled=false;requestAnimationFrame(()=>{resizeEditor();renderDrawing();renderObjects();setPageZoom(pageZoom,fitMode)})}
function applyView(){view.layout=currentNotebook.layout;view.pageView=currentNotebook.pageView;view.tool=currentNotebook.tool;pageViewport.dataset.layout=view.layout;pageViewport.dataset.tool=view.tool;if(isEndlessWriting())pageViewport.scrollLeft=0;el('notebook-drawing-ink').value=view.ink;el('notebook-pen-size').value=String(view.pen);book.dataset.layout=view.layout;book.dataset.tool=view.tool;editor.readOnly=view.tool==='draw';rich?.enable?.(view.tool!=='draw');drawingCanvas.style.pointerEvents=view.tool==='draw'?'auto':'none';for(const button of viewTools.querySelectorAll('[data-tool]')){const selected=button.dataset.tool===view.tool;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));button.disabled=true}for(const control of viewTools.querySelectorAll('.draw-control'))control.hidden=view.tool!=='draw';el('notebook-pdf-tools').hidden=view.layout!=='pdf';if(view.layout==='endless'&&view.tool==='draw'){editorSurface.style.width=currentNotebook.board.width+'px';editorSurface.style.height=currentNotebook.board.height+'px'}else{editorSurface.style.removeProperty('width');editorSurface.style.removeProperty('height');if(view.layout!=='endless')editor.style.removeProperty('height')}renderPages()}
el('notebook-drawing-ink').oninput=()=>{view.ink=el('notebook-drawing-ink').value;saveView()};el('notebook-pen-size').oninput=()=>{view.pen=Number(el('notebook-pen-size').value);saveView()};
const drawTool=el('notebook-draw-tool'),shapePicker=el('notebook-shape'),useShape=el('notebook-use-shape');
function setDrawTool(tool){
 view.drawTool=tool;
 drawTool.value=tool;
 drawingCanvas.dataset.tool=tool;
 const shaping=tool==='shape';
 useShape.classList.toggle('active',shaping);
 useShape.setAttribute('aria-pressed',String(shaping));
 useShape.title=shaping?'Drag on the page to draw the selected shape':'Activate the selected shape';
}
drawTool.onchange=()=>setDrawTool(drawTool.value);
function activateShape(){
 view.shape=shapePicker.value;
 setDrawTool('shape');
}
shapePicker.onchange=activateShape;
useShape.onclick=()=>{if(view.drawTool==='shape')setDrawTool('pen');else activateShape()};
setDrawTool(view.drawTool);
el('notebook-undo-drawing').onclick=()=>{if(objects().length)objects().pop();else drawing().pop();renderDrawing();renderObjects();persist()};el('notebook-clear-drawing').onclick=()=>{if(!drawing().length&&!objects().length||!confirm('Clear every drawing and object on this page?'))return;setDrawing([]);active.pageObjects[active.pageIndex]=[];renderDrawing();renderObjects();persist()};
el('notebook-previous-page').onclick=()=>turnPage(-1);el('notebook-next-page').onclick=()=>turnPage(1);
function addPage(after=active.pageIndex){storePage();const index=Math.min(active.pages.length,after+1);active.pages.splice(index,0,'');if(Array.isArray(active.pageDeltas))active.pageDeltas.splice(index,0,null);active.pageDrawings.splice(index,0,[]);active.pageObjects.splice(index,0,[]);active.pageIndex=index;loadPage();drawPageNavigation();renderPages();persist()}
function deletePage(){if(!confirm('Delete page '+(active.pageIndex+1)+'?'))return;const index=active.pageIndex;if(active.pages.length===1){active.pages[0]='';active.pageDeltas=[];active.pageDrawings=[[]];active.pageObjects=[[]]}else{active.pages.splice(index,1);active.pageDeltas?.splice(index,1);active.pageDrawings.splice(index,1);active.pageObjects.splice(index,1);active.pageIndex=Math.min(index,active.pages.length-1)}loadPage();drawPageNavigation();renderPages();persist()}
function movePage(offset){const from=active.pageIndex,to=from+offset;if(to<0||to>=active.pages.length)return;storePage();for(const list of [active.pages,active.pageDeltas,active.pageDrawings,active.pageObjects])if(Array.isArray(list))[list[from],list[to]]=[list[to],list[from]];active.pageIndex=to;loadPage();renderPages();persist()}
el('notebook-add-page').onclick=()=>addPage();el('notebook-delete-page').onclick=deletePage;el('notebook-move-page-up').onclick=()=>movePage(-1);el('notebook-move-page-down').onclick=()=>movePage(1);el('notebook-page-overview').onclick=()=>{pageOverview=!pageOverview;el('notebook-page-overview').classList.toggle('active',pageOverview);renderPages()};
function persist(){currentNotebook.activeSection=active.id;state.activeNotebook=currentNotebook.id;state.notes=notebooks[0].sections[0].notes;state.notebookStyle=notebooks[0].sections[0].style;save();el('note-status').textContent='Saving to your account…'}
const fontList=el('notebook-font'),fontSummary=el('notebook-font-current');
function loadNotebookFont(family){
 const {system,variant}=fontMetadata.get(family);
 if(system)return Promise.resolve();
 if(loadedFonts.has(family))return loadedFonts.get(family);
 const weight=variant.replace('i',''),italic=variant.endsWith('i');
 const axis=italic?':ital,wght@1,'+weight:':wght@'+weight;
 const link=document.createElement('link');
 link.rel='stylesheet';
 link.href='https://fonts.googleapis.com/css2?family='+encodeURIComponent(family).replace(/%20/g,'+')+axis+'&display=swap';
 const request=new Promise((resolve,reject)=>{
  link.onload=async()=>{
   try{await document.fonts?.load((italic?'italic ':'')+weight+' 16px '+JSON.stringify(family));resolve()}
   catch(error){reject(error)}
  };
  link.onerror=reject;
 }).catch(error=>{loadedFonts.delete(family);link.remove();throw error});
 loadedFonts.set(family,request);
 document.head.append(link);
 return request;
}
const fontObserver=window.IntersectionObserver&&new window.IntersectionObserver(entries=>{
 for(const entry of entries){
  if(!entry.isIntersecting)continue;
  fontObserver.unobserve(entry.target);
  loadNotebookFont(entry.target.dataset.font).catch(()=>{});
 }
},{root:fontList});
function styleFontPreview(element,family){
 const {variant}=fontMetadata.get(family);
 element.style.fontFamily=fonts[family];
 element.style.fontWeight=variant.replace('i','');
 element.style.fontStyle=variant.endsWith('i')?'italic':'normal';
}
const fontHistoryKey='study-grove-notebook-fonts',recentFontLimit=24;
let pinnedFonts=[],recentFonts=[];
function validFontHistory(values){
 return Array.isArray(values)?[...new Set(values.filter(font=>fontMetadata.has(font)))]:[];
}
try{
 const saved=JSON.parse(localStorage.getItem(fontHistoryKey));
 pinnedFonts=validFontHistory(saved?.pinned);
 recentFonts=validFontHistory(saved?.recent).slice(0,recentFontLimit);
}catch{}
function saveFontHistory(){
 try{localStorage.setItem(fontHistoryKey,JSON.stringify({pinned:pinnedFonts,recent:recentFonts}))}catch{}
}
function rememberFont(font){
 recentFonts=[font,...recentFonts.filter(item=>item!==font)].slice(0,recentFontLimit);
}
function renderFontOptions(){
 const ordered=new Set([...pinnedFonts,...recentFonts,...fontNames]);
 fontObserver?.disconnect();
 fontList.replaceChildren();
 for(const font of ordered){
  const row=document.createElement('div'),option=document.createElement('button'),pin=document.createElement('button');
  row.className='notebook-font-row';
  option.type=pin.type='button';
  option.className='notebook-font-option';
  option.dataset.font=pin.dataset.pinFont=font;
  option.textContent=font;
  option.setAttribute('aria-pressed',String(font===currentNotebook.font));
  styleFontPreview(option,font);
  option.onclick=()=>{
   currentNotebook.font=font;
   rememberFont(font);
   saveFontHistory();
   applyFont();
   fontSummary.parentElement.open=false;
   fontSummary.focus();
   renderFontOptions();
   persist();
  };
  const pinned=pinnedFonts.includes(font);
  pin.className='notebook-font-pin';
  pin.textContent=pinned?'★':'☆';
  pin.setAttribute('aria-label',(pinned?'Unpin ':'Pin ')+font);
  pin.setAttribute('aria-pressed',String(pinned));
  pin.onclick=()=>{
   pinnedFonts=pinned?pinnedFonts.filter(item=>item!==font):[...pinnedFonts,font];
   saveFontHistory();
   renderFontOptions();
   const replacement=fontList.querySelector('[data-pin-font="'+CSS.escape(font)+'"]');
   replacement?.focus();
  };
  row.append(option,pin);
  fontList.append(row);
  if(!fontMetadata.get(font).system)fontObserver?.observe(option);
 }
}
function applyFont(){
 const selected=currentNotebook.font;
 fontSummary.textContent=selected;
 styleFontPreview(fontSummary,selected);
 book.style.setProperty('--note-font',fonts[selected]);
 el('note-front-cover').style.setProperty('--note-font',fonts[selected]);
 const result=el('notebook-font-status');
 if(fontMetadata.get(selected).system){result.textContent='Standard font · availability depends on your device.';return}
 result.textContent='Loading '+selected+'…';
 loadNotebookFont(selected).then(()=>{
  if(currentNotebook.font===selected)result.textContent='Google Fonts · '+selected;
 }).catch(()=>{
  if(currentNotebook.font===selected)result.textContent='Font could not load. Choose it again to retry.';
 });
}
const libraryList=document.createElement('div');libraryList.className='notebook-document-list';el('notebook-select').closest('label').hidden=true;el('notebook-add').before(libraryList);
function relativeOpened(value){const elapsed=Math.max(0,Date.now()-value),minutes=Math.floor(elapsed/60000);if(minutes<1)return'Just now';if(minutes<60)return minutes+' min ago';const hours=Math.floor(minutes/60);if(hours<24)return hours+' hr ago';const days=Math.floor(hours/24);return days===1?'Yesterday':days+' days ago'}
function renameNotebook(notebook){const next=prompt('Rename this notebook',notebook.name);if(next===null)return;const value=next.trim().slice(0,60);if(!value)return alert('Enter a notebook name.');notebook.name=value;if(notebook===currentNotebook){el('notebook-name').value=value;el('note-cover-name').textContent=value}drawLibrary();persist()}
function copyNotebook(notebook){const copy=structuredClone(notebook);copy.id=crypto.randomUUID();copy.name=(notebook.name+' copy').slice(0,60);copy.owner='me';copy.lastOpened=Date.now();copy.sharedWith=[];copy.sections.forEach(section=>{section.id=crypto.randomUUID()});notebooks.unshift(copy);openNotebook(copy);persist()}
let sharingNotebook=null;function renderSharing(){el('notebook-share-people').replaceChildren();if(!sharingNotebook)return;el('notebook-share-name').textContent=sharingNotebook.name;for(const person of sharingNotebook.sharedWith){const row=document.createElement('div');row.className='notebook-share-person';const username=document.createElement('strong');username.textContent='@'+person.username;const role=document.createElement('select');for(const value of ['editor','commenter','viewer']){const option=document.createElement('option');option.value=value;option.textContent=value[0].toUpperCase()+value.slice(1);role.append(option)}role.value=person.role;role.setAttribute('aria-label','Access for @'+person.username);role.onchange=()=>{person.role=role.value;persist();drawLibrary()};const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';remove.onclick=()=>{sharingNotebook.sharedWith=sharingNotebook.sharedWith.filter(item=>item!==person);renderSharing();drawLibrary();persist()};row.append(username,role,remove);el('notebook-share-people').append(row)}if(!sharingNotebook.sharedWith.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='Only you have access.';el('notebook-share-people').append(empty)}}
function shareNotebook(notebook){sharingNotebook=notebook;el('notebook-share-username').value='';el('notebook-share-status').textContent='';renderSharing();shareDialog.showModal();el('notebook-share-username').focus()}
shareDialog.querySelector('form').onsubmit=event=>{event.preventDefault();if(!sharingNotebook)return;const username=el('notebook-share-username').value.trim().replace(/^@/,''),role=el('notebook-share-role').value;if(!/^[A-Za-z0-9_]{3,24}$/.test(username)){el('notebook-share-status').textContent='Enter a valid username with 3–24 letters, numbers, or underscores.';return}const existing=sharingNotebook.sharedWith.find(person=>person.username.toLowerCase()===username.toLowerCase());if(existing)existing.role=role;else sharingNotebook.sharedWith.push({username,role});el('notebook-share-username').value='';el('notebook-share-status').textContent='Access saved for @'+username+'.';renderSharing();drawLibrary();persist()};el('notebook-share-close').onclick=()=>shareDialog.close();shareDialog.addEventListener('close',()=>{sharingNotebook=null});
function removeNotebook(notebook){const index=notebooks.indexOf(notebook);if(index<0||!confirm('Delete “'+notebook.name+'” and all of its pages? This cannot be undone.'))return;const files=notebook.sections.flatMap(section=>[...(section.style.files||[]),...(section.style.coverFile?[section.style.coverFile]:[])]);notebooks.splice(index,1);if(!notebooks.length){const section=newSection();ensurePages(section);notebooks.push({id:crypto.randomUUID(),name:'My notebook',font:'Georgia',layout:'notebook',pageView:'one',tool:'type',paper:section.style.paper,board:{width:2400,height:1600},owner:'me',lastOpened:Date.now(),sharedWith:[],sections:[section]})}openNotebook(notebooks[Math.min(index,notebooks.length-1)]);const remaining=new Set(notebooks.flatMap(item=>item.sections).flatMap(section=>[...(section.style.files||[]),...(section.style.coverFile?[section.style.coverFile]:[])].map(file=>file.id)));for(const file of files)if(!remaining.has(file.id))void erase(file);persist();el('note-status').textContent='Notebook deleted.'}
function drawLibrary(){const picker=el('notebook-select');picker.replaceChildren();libraryList.replaceChildren();for(const notebook of [...notebooks].sort((a,b)=>b.lastOpened-a.lastOpened)){const option=document.createElement('option');option.value=notebook.id;option.textContent=notebook.name;picker.append(option);const row=document.createElement('article');row.className='notebook-document-row';if(notebook===currentNotebook)row.classList.add('current');const open=document.createElement('button');open.type='button';open.className='notebook-document-open';const title=document.createElement('strong'),meta=document.createElement('span');title.textContent=notebook.name;meta.textContent=(notebook.owner==='me'?'Me':notebook.owner)+' · '+relativeOpened(notebook.lastOpened)+(notebook.sharedWith.length?' · Shared with '+notebook.sharedWith.length:'');open.append(title,meta);open.onclick=()=>openNotebook(notebook);const share=document.createElement('button');share.type='button';share.className='notebook-share';share.textContent='Share';share.onclick=()=>shareNotebook(notebook);const menu=document.createElement('details');menu.className='notebook-document-menu';const summary=document.createElement('summary');summary.setAttribute('aria-label','Actions for '+notebook.name);summary.textContent='⋮';menu.append(summary);for(const [label,action]of [['Rename',()=>renameNotebook(notebook)],['Make a copy',()=>copyNotebook(notebook)],['Delete',()=>removeNotebook(notebook)]]){const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=()=>{menu.open=false;action()};menu.append(button)}row.append(open,share,menu);libraryList.append(row)}picker.value=currentNotebook.id;renderFontOptions();applyFont()}
function openNotebook(notebook){currentNotebook.activeSection=active.id;currentNotebook=notebook;currentNotebook.lastOpened=Date.now();sections=notebook.sections;el('notebook-name').value=notebook.name;select(sections.find(s=>s.id===notebook.activeSection)||sections[0]);drawLibrary()}
window.addStudyNotebook=(name,text)=>{
 const section=newSection('AI study material');
 section.style.paper='blank';
 section.pages=[text];
 ensurePages(section);
 const notebook={id:crypto.randomUUID(),name,font:'Arial',layout:'endless',pageView:'one',
  tool:'type',paper:'blank',board:{width:2400,height:1600},owner:'me',
  lastOpened:Date.now(),sharedWith:[],sections:[section]};
 notebooks.push(notebook);
 openNotebook(notebook);
};
el('notebook-select').onchange=()=>{const notebook=notebooks.find(n=>n.id===el('notebook-select').value);if(notebook)openNotebook(notebook)};
el('notebook-add').onclick=()=>{el('new-notebook-name').value='Notebook '+(notebooks.length+1);createDialog.showModal();el('new-notebook-name').focus();el('new-notebook-name').select()};
el('new-notebook-cancel').onclick=()=>createDialog.close();el('new-notebook-layout').onchange=()=>{el('new-notebook-page-view-label').hidden=el('new-notebook-layout').value!=='notebook'};
const createForm=createDialog.querySelector?.('form');if(createForm)createForm.onsubmit=event=>{if(event.submitter?.value!=='create')return;const paperType=el('new-notebook-paper').value,section=newSection(),layout=el('new-notebook-layout').value;section.style.paper=paperType;ensurePages(section);const notebook={id:crypto.randomUUID(),name:el('new-notebook-name').value.trim().slice(0,60)||'Untitled notebook',font:'Arial',layout,pageView:layout==='notebook'?el('new-notebook-page-view').value:'one',tool:el('new-notebook-tool').value,paper:paperType,board:{width:2400,height:1600},owner:'me',lastOpened:Date.now(),sharedWith:[],sections:[section]};notebooks.push(notebook);openNotebook(notebook);persist()};
el('notebook-name').oninput=()=>{currentNotebook.name=el('notebook-name').value.trim().slice(0,60)||'Untitled notebook';drawLibrary();el('note-cover-name').textContent=currentNotebook.name;persist()};
function drawTabs(){tabs.replaceChildren();sections.forEach((section,index)=>{const button=document.createElement('button');button.type='button';button.className='notebook-side-tab';button.dataset.cover=section.style.cover;button.textContent=section.name;button.setAttribute('aria-pressed',String(section===active));button.setAttribute('aria-controls','note-book');button.onclick=()=>select(section);button.onkeydown=event=>{let next;if(event.key==='ArrowDown')next=(index+1)%sections.length;if(event.key==='ArrowUp')next=(index+sections.length-1)%sections.length;if(event.key==='Home')next=0;if(event.key==='End')next=sections.length-1;if(next!==undefined){event.preventDefault();select(sections[next]);tabs.children[next].querySelector('.notebook-side-tab').focus()}};const row=document.createElement('div');row.className='notebook-tab-row';const remove=document.createElement('button');remove.type='button';remove.className='notebook-tab-remove';remove.textContent='×';remove.setAttribute('aria-label','Delete '+section.name+' notebook tab');remove.onclick=()=>deleteSection(section);row.append(button,remove);tabs.append(row)});el('note-section-count').textContent=sections.length+(sections.length===1?' tab':' tabs');el('note-add-section').disabled=false}
function deleteSection(section){const index=sections.indexOf(section);if(index<0)return;const files=[...(section.style.files||[]),...(section.style.coverFile?[section.style.coverFile]:[])];sections.splice(index,1);if(!sections.length)sections.push({id:crypto.randomUUID(),name:'My notes',notes:'',style:style()});if(active===section)select(sections[Math.min(index,sections.length-1)]);else changed();const remaining=new Set(notebooks.flatMap(n=>n.sections).flatMap(s=>[...(s.style.files||[]),...(s.style.coverFile?[s.style.coverFile]:[])].map(f=>f.id)));for(const file of files)if(!remaining.has(file.id))void erase(file);const next=Math.min(index,sections.length-1);tabs.children[next]?.querySelector('.notebook-side-tab')?.focus()}
function fileUrl(file){return '/api/notebook-files?id='+encodeURIComponent(file.id)}
function drawFiles(){tray.replaceChildren();el('note-cover-decorations').replaceChildren();el('note-attachments').replaceChildren();for(const file of design.files){if(file.type.startsWith('image/')){for(const box of [tray,el('note-cover-decorations')]){const item=document.createElement('div');item.className='uploaded-decoration';const image=document.createElement('img');image.src=fileUrl(file);image.alt=file.name;const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Remove '+file.name);remove.onclick=()=>removeFile(file);item.append(image,remove);box.append(item)}}else{const row=document.createElement('div');row.className='notebook-file-row';const link=document.createElement('a');link.href=fileUrl(file);link.download=file.name;link.textContent=file.name;const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';remove.setAttribute('aria-label','Remove '+file.name);remove.onclick=()=>removeFile(file);row.append(link,remove);el('note-attachments').append(row)}}}
function draw(){drawPageNavigation();book.dataset.paper=design.paper;book.dataset.cover=design.cover;el('note-front-cover').dataset.cover=design.cover;cover.value=design.cover;const heading=design.title.trim()||active.name;el('note-title-preview').textContent=heading;el('note-cover-name').textContent=currentNotebook.name;const picture=el('note-cover-picture');picture.hidden=!design.coverFile;if(design.coverFile)picture.src=fileUrl(design.coverFile);else picture.removeAttribute('src');el('note-remove-cover').hidden=!design.coverFile;drawFiles();drawTabs();renderPages()}
async function erase(file){try{const response=await fetch(fileUrl(file),{method:'DELETE'});if(!response.ok)el('note-upload-status').textContent='Removed from the notebook; stored file could not be deleted. Try again later.'}catch{el('note-upload-status').textContent='Removed from the notebook; stored file could not be deleted.'}}
function removeFile(file){design.files=design.files.filter(f=>f.id!==file.id);changed();void erase(file)}
let opened=false;el('note-cover-toggle').onclick=()=>{opened=!opened;el('note-pages').hidden=!opened;pageViewport.hidden=!opened;toolbar.hidden=!opened;zoomTools.hidden=!opened;viewTools.hidden=!opened;el('note-front-cover').hidden=opened;el('note-cover-toggle').textContent=opened?'Show cover':'Open notebook';el('note-cover-toggle').setAttribute('aria-expanded',String(opened));if(opened)requestAnimationFrame(()=>fitPage('width'))};pageViewport.hidden=true;zoomTools.hidden=true;viewTools.hidden=true;
let uploading=false;
async function upload(input,isCover){if(uploading)return;const files=Array.from(input.files||[]);if(!files.length)return;const target=active;uploading=true;el('note-cover-file').disabled=true;el('note-decoration-file').disabled=true;const result=el('note-upload-status');let saved=0;try{for(const file of files){if(file.size>5242880||file.size<1||!['image/jpeg','image/png','image/webp',...(isCover?[]:['application/pdf'])].includes(file.type))throw Error('Choose '+(isCover?'a JPG, PNG, or WebP picture':'a JPG, PNG, WebP, or PDF file')+' up to 5 MB.');if(!isCover&&target.style.files.length>=20)throw Error('This tab has 20 uploaded files. Remove one before adding more.');result.textContent='Uploading '+file.name+'…';const form=new FormData();form.set('file',file);const response=await fetch('/api/notebook-files',{method:'POST',body:form});const data=await response.json();if(!response.ok)throw Error(data.error||'Upload failed.');if(!validFile(data))throw Error('Unexpected upload response.');if(isCover){const old=target.style.coverFile;target.style.coverFile=data;if(old)void erase(old)}else target.style.files.push(data);saved++;changed()}result.textContent=saved===1?'File saved to your notebook.':saved+' files saved to your notebook.'}catch(error){result.textContent=(saved?saved+' file(s) saved. ':'')+error.message}finally{input.value='';uploading=false;el('note-cover-file').disabled=false;el('note-decoration-file').disabled=false}}
el('note-cover-file').onchange=()=>upload(el('note-cover-file'),true);el('note-decoration-file').onchange=()=>upload(el('note-decoration-file'),false);el('note-remove-cover').onclick=()=>{if(!design.coverFile)return;const file=design.coverFile;design.coverFile=null;changed();void erase(file)};
let pageAnimation=null;
function drawPageNavigation(){el('note-page-previous').disabled=active.pageIndex===0;el('note-page-count').textContent='Page '+(active.pageIndex+1)+' of '+active.pages.length;el('note-page-next').title=active.pageIndex===active.pages.length-1?'Turn to a new blank page':'Next page'}
function turnPage(direction,overflow){if(direction<0&&active.pageIndex===0)return;storePage();if(direction>0&&active.pageIndex===active.pages.length-1){active.pages.push('');active.pageDrawings.push([]);active.pageObjects.push([])}active.pageIndex+=direction;loadPage();if(overflow){rich.prepend(overflow.delta);storePage()}drawPageNavigation();renderPages();if(overflow){rich.focus(overflow.index);pageViewport.scrollTop=0}persist();pageAnimation?.cancel();if(!overflow&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&book.animate){const angle=direction>0?-12:12;pageAnimation=book.animate([{transform:'perspective(1100px) rotateY('+angle+'deg)',opacity:.65},{transform:'perspective(1100px) rotateY(0deg)',opacity:1}],{duration:280,easing:'ease-out'})}}
el('note-page-previous').onclick=()=>turnPage(-1);el('note-page-next').onclick=()=>turnPage(1);
document.addEventListener('keydown',event=>{if(!opened||view.tool!=='draw'||event.altKey||event.shiftKey||event.key.toLowerCase()!=='z'||(!event.ctrlKey&&!event.metaKey))return;event.preventDefault();if(objects().length)objects().pop();else if(drawing().length)drawing().pop();renderDrawing();renderObjects();persist()});
document.addEventListener('keydown',event=>{if(!opened||view.tool!=='draw'||event.key!=='Delete'||event.target.closest?.('[contenteditable],input,select'))return;const remaining=drawing().filter(stroke=>!stroke.selected);if(remaining.length!==drawing().length){event.preventDefault();setDrawing(remaining);renderDrawing();persist()}});
document.addEventListener('keydown',event=>{if(!opened||view.layout==='endless'||document.body.dataset.activeTab!=='notes'||event.repeat||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;if(event.target.closest?.('input,textarea,select,[contenteditable],summary,#notebook-toolbar'))return;if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();turnPage(event.key==='ArrowRight'?1:-1)}});
function changed(){draw();persist()}
function select(section){active=section;ensurePages(active);design=active.style;title.value=design.title;name.value=active.name;loadPage();draw();applyView();persist()}
if(!rich)editor.oninput=()=>{storePage();resizeEditor();paginateIfNeeded();persist()};
name.oninput=()=>{active.name=name.value.trim().slice(0,24)||'Untitled';changed()};
el('note-add-section').onclick=()=>{const section={id:crypto.randomUUID(),name:'Section '+(sections.length+1),notes:'',style:style({cover:covers[sections.length%covers.length],paper:currentNotebook.paper})};sections.push(section);select(section);name.focus();name.select()};
cover.onchange=()=>{design.cover=covers.includes(cover.value)?cover.value:'sage';changed()};title.oninput=()=>{design.title=title.value.slice(0,60);changed()};
title.value=design.title;name.value=active.name;loadPage();state.activeNotebook=currentNotebook.id;currentNotebook.activeSection=active.id;el('notebook-name').value=currentNotebook.name;state.notebookStyle=notebooks[0].sections[0].style;draw();drawLibrary();applyView();
})();

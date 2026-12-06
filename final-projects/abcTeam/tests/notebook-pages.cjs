const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{webcrypto}=require('node:crypto');
function setup(state={notes:'Existing notes'},useRich=false){const nodes=new Map(),handlers={},animations=[],created=[];let saves=0,reduced=false;function node(){const n={value:'',dataset:{},style:{setProperty(){},removeProperty(){}},children:[],scrollWidth:928,scrollHeight:1056,clientWidth:496,clientHeight:824,classList:{add(){},toggle(){}},get options(){return this.children},replaceChildren(){this.children=[]},append(...items){for(const item of items){if(item.parent)item.remove();this.children.push(item);item.parent=this}},before(){},closest(){return node()},remove(){if(this.parent)this.parent.children=this.parent.children.filter(item=>item!==this)},setAttribute(){},removeAttribute(){},focus(){},select(){},querySelector(selector){if(selector.includes('notebook-side-tab'))return this.children[0];this.queries=this.queries||{};return this.queries[selector]||(this.queries[selector]=node())},querySelectorAll(selector){return selector.includes('notebook-page-preview')?this.children.filter(item=>item.className==='notebook-page-preview'):[]},getBoundingClientRect(){return{left:0,top:0,width:816,height:820}},getContext(){return{scale(){},setTransform(){},clearRect(){},beginPath(){},moveTo(){},lineTo(){},setLineDash(){},stroke(){}}},setPointerCapture(){this.captured=true},hasPointerCapture(){return!!this.captured},releasePointerCapture(){this.captured=false},addEventListener(){},scrollTo(){},animate(frames,options){animations.push({frames,options});return{cancel(){}}}};created.push(n);return n}const el=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)};let richValue=null,richChange;const window={addEventListener(){},matchMedia:()=>({matches:reduced})};if(useRich)window.StudyNotebookEditor={create(editor,onChange){richChange=onChange;return{load(delta,text){richValue=delta?JSON.parse(JSON.stringify(delta)):{ops:[{insert:(text||'')+'\n'}]}},text(){return richValue.ops.map(op=>op.insert).join('').replace(/\n$/,'')},delta(){return JSON.parse(JSON.stringify(richValue))}}}};const document={body:{dataset:{activeTab:'notes'}},head:node(),querySelector:s=>el(s.replace(/^#/,'')),createElement:node,addEventListener:(event,fn)=>handlers[event]=fn};vm.runInNewContext(fs.readFileSync('public/study-assets/notebook.js','utf8'),{window,document,state,save(){saves++},crypto:webcrypto,requestAnimationFrame:fn=>fn(),confirm:()=>true});return{created,setRich(value){richValue=value;richChange()},getRich:()=>richValue,el,state,handlers,animations,reduce:()=>reduced=true,saves:()=>saves}}
test('old notes become page one; arrows save separate pages and do not overwrite existing text',()=>{const h=setup();const section=h.state.notebooks[0].sections[0];assert.equal(section.pages[0],'Existing notes');assert.equal(h.el('note-page-previous').disabled,true);h.el('notebook').value='Edited first page';h.el('notebook').oninput();h.el('note-page-next').onclick();assert.equal(h.el('notebook').value,'');h.el('notebook').value='Second page';h.el('notebook').oninput();h.el('note-page-previous').onclick();assert.equal(h.el('notebook').value,'Edited first page');h.el('note-page-next').onclick();assert.equal(h.el('notebook').value,'Second page');assert.equal(section.pages.length,2);assert.equal(h.el('note-page-count').textContent,'Page 2 of 2');assert.equal(h.state.notes,'Edited first page');assert(h.animations.length>0);assert(h.saves()>0)});
test('each tab remembers its own page and reload restores the selected page',()=>{const h=setup();h.el('note-page-next').onclick();h.el('notebook').value='First tab, page two';h.el('notebook').oninput();h.el('note-add-section').onclick();assert.equal(h.el('notebook').value,'');h.el('notebook').value='Second tab';h.el('notebook').oninput();h.el('notebook-tabs').children[0].children[0].onclick();assert.equal(h.el('notebook').value,'First tab, page two');const restored=setup(JSON.parse(JSON.stringify(h.state)));assert.equal(restored.el('notebook').value,'First tab, page two');assert.equal(restored.el('note-page-count').textContent,'Page 2 of 2');restored.el('note-page-previous').onclick();assert.equal(restored.el('notebook').value,'Existing notes')});
test('keyboard arrows turn open pages but preserve text cursor keys and respect reduced motion',()=>{const h=setup();h.el('note-cover-toggle').onclick();let prevented=0;const key=target=>h.handlers.keydown({key:'ArrowRight',target,preventDefault(){prevented++}});key({closest:()=>({})});assert.equal(h.el('note-page-count').textContent,'Page 1 of 1');key({closest:()=>null});assert.equal(prevented,1);assert.equal(h.el('note-page-count').textContent,'Page 2 of 2');h.reduce();const count=h.animations.length;h.el('note-page-next').onclick();assert.equal(h.animations.length,count);assert.equal(h.el('note-page-count').textContent,'Page 3 of 3')});

test('formatted pages keep their own highlights and checkboxes through page turns and reload',()=>{const h=setup({notes:'Old plain notes'},true);assert.equal(h.getRich().ops[0].insert,'Old plain notes\n');h.setRich({ops:[{insert:'Highlighted',attributes:{background:'#fff0a3'}},{insert:'\n'}]});h.el('note-page-next').onclick();h.setRich({ops:[{insert:'Checklist'},{insert:'\n',attributes:{list:'checked'}}]});h.el('note-page-previous').onclick();assert.equal(h.getRich().ops[0].attributes.background,'#fff0a3');assert.equal(h.state.notebooks[0].sections[0].pages[0],'Highlighted');const restored=setup(JSON.parse(JSON.stringify(h.state)),true);restored.el('note-page-next').onclick();assert.equal(restored.getRich().ops[1].attributes.list,'checked');assert.equal(restored.state.notebooks[0].sections[0].pages[1],'Checklist')});

test('saved notebook layouts render without an editor layout selector',()=>{
 const open=(layout,pageView='one')=>setup({notebooks:[{
  id:'saved',name:'Saved notebook',layout,pageView,
  sections:[{id:'notes',name:'Notes',pages:['Existing notes','Second page']}]
 }]});
 const pdf=open('pdf');
 const stage=pdf.created.find(node=>node.className==='notebook-page-stage pdf-pages');
 assert.equal(stage.children.length,2);
 stage.children.find(node=>node.className==='notebook-page-preview').onclick();
 assert.equal(pdf.el('notebook').value,'Second page');
 assert.equal(pdf.state.notebooks[0].sections.length,1);
 assert(!pdf.created.find(node=>node.className==='notebook-view-tools').innerHTML.includes('id="notebook-layout"'));
 const spread=open('notebook','two');
 assert.equal(spread.el('note-pages').dataset.pageView,'two');
 assert(spread.el('note-pages').children.some(node=>node.className==='notebook-page-preview'));
 assert.equal(open('endless').el('note-book').dataset.layout,'endless');
});
test('selecting a shape activates it and saves its final endpoints on the current page',()=>{
 const h=setup({notebooks:[{
  id:'drawing',tool:'draw',sections:[{id:'notes',name:'Notes',pages:['','']}]
 }]});
 const canvas=h.created.find(node=>node.className==='notebook-drawing-canvas');
 const picker=h.el('notebook-shape'),tool=h.el('notebook-draw-tool');
 picker.value='line';
 picker.onchange();
 assert.equal(tool.value,'shape');
 h.el('notebook-use-shape').onclick();
 assert.equal(tool.value,'pen');
 h.el('notebook-use-shape').onclick();
 assert.equal(tool.value,'shape');
 h.el('notebook-drawing-ink').value='#112233';
 h.el('notebook-drawing-ink').oninput();
 canvas.onpointerdown({pointerId:1,clientX:100,clientY:100});
 canvas.onpointerup({type:'pointerup',pointerId:1,clientX:160,clientY:150});
 const section=h.state.notebooks[0].sections[0];
 const line=section.pageDrawings[0][0];
 assert.equal(line.shape,'line');
 assert.equal(line.color,'#112233');
 assert.equal(line.points[1][0],160/816);
 canvas.onpointerdown({pointerId:1,clientX:20,clientY:20});
 canvas.onpointercancel({type:'pointercancel',pointerId:1});
 assert.equal(section.pageDrawings[0].length,1);
 h.el('notebook-next-page').onclick();
 assert.equal(section.pageDrawings[1].length,0);
 const restored=setup(JSON.parse(JSON.stringify(h.state)));
 restored.el('note-page-previous').onclick();
 assert.equal(restored.state.notebooks[0].sections[0].pageDrawings[0][0].shape,'line');
});
test('captured strokes keep off-page coordinates so the canvas clips them',()=>{
 const h=setup({notebooks:[{id:'drawing',tool:'draw',sections:[{id:'notes',name:'Notes'}]}]});
 const canvas=h.created.find(node=>node.className==='notebook-drawing-canvas');
 const points=h.state.notebooks[0].sections[0].pageDrawings;
 canvas.onpointerdown({pointerId:1,clientX:400,clientY:400});
 canvas.onpointermove({pointerId:1,clientX:1000,clientY:450});
 canvas.onpointermove({pointerId:1,clientX:1100,clientY:600});
 canvas.onpointerup({type:'pointerup',pointerId:1});
 assert.equal(points[0][0].points[2][0],1000/816);
 assert.equal(points[0][0].points[3][0],1100/816);
 const picker=h.el('notebook-shape');
 picker.value='line';
 picker.onchange();
 canvas.onpointerdown({pointerId:1,clientX:400,clientY:400});
 canvas.onpointerup({type:'pointerup',pointerId:1,clientX:-100,clientY:500});
 assert.equal(points[0][1].points[1][0],-100/816);
});

test('integrated zoom retains bounds and fit controls',()=>{const h=setup();h.el('note-cover-toggle').onclick();assert.equal(h.el('notebook-zoom-level').value,'50%');h.el('notebook-zoom').value='500';h.el('notebook-zoom').oninput();assert.equal(h.el('notebook-zoom-level').value,'200%');h.el('notebook-zoom').value='5';h.el('notebook-zoom').oninput();assert.equal(h.el('notebook-zoom-level').value,'25%')});

test('typing and arrow keys in Endless mode preserve manual zoom and scroll',()=>{
 const h=setup({notebooks:[{
  id:'endless',layout:'endless',sections:[{id:'notes',name:'Notes'}]
 }]});
 h.el('note-cover-toggle').onclick();
 h.el('notebook-zoom').value='125';
 h.el('notebook-zoom').oninput();
 const viewport=h.created.find(node=>node.className==='notebook-page-viewport');
 viewport.scrollTop=300;
 viewport.scrollTo=()=>{throw Error('Typing should not reset the viewport')};
 const editor=h.el('notebook');
 editor.querySelector('.ql-editor').scrollHeight=980;
 editor.value='Typed text';
 editor.oninput();
 assert.equal(editor.style.height,'1020px');
 assert.equal(h.el('notebook-zoom-level').textContent,'125%');
 assert.equal(viewport.scrollTop,300);
 h.handlers.keydown({key:'ArrowRight',target:{closest:()=>null},preventDefault(){throw Error('Endless has no page shortcut')}});
 assert.equal(h.state.notebooks[0].sections[0].pageIndex,0);
});

test('Endless writing fits the viewport while Endless drawing retains a wider scrollable board',()=>{
 const open=tool=>setup({notebooks:[{
  id:'endless',layout:'endless',tool,sections:[{id:'notes',name:'Notes'}]
 }]});
 for(const tool of ['type','draw']){
  const h=open(tool);
  h.el('note-cover-toggle').onclick();
  const viewport=h.created.find(node=>node.className==='notebook-page-viewport');
  const shell=h.created.find(node=>node.className==='notebook-page-shell');
  assert.equal(viewport.dataset.layout,'endless');
  assert.equal(viewport.dataset.tool,tool);
  assert.equal(shell.style.width==='100%',tool==='type');
 }
});

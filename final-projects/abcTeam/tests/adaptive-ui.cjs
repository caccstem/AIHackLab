const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class Element{constructor(){this.children=[];this.value='';this.textContent='';this.hidden=false;this.disabled=false;this.classList={toggle(){}}}append(...n){this.children.push(...n)}replaceChildren(...n){this.children=n}setAttribute(k,v){this[k]=v}focus(){}querySelectorAll(){return this.children}get firstElementChild(){return this.children[0]}}
function setup(){const nodes=new Map(),el=s=>{if(!nodes.has(s))nodes.set(s,new Element());return nodes.get(s)};let now=0,lastCard,lastLanguage,saves=0;const ticks=[],handlers={},state={cards:[],reviews:0,known:0};const window={};const context=vm.createContext({window,state,document:{querySelector:el,createElement:()=>new Element(),addEventListener:(name,fn)=>handlers[name]=fn},Math,Number,String,Set,Map,JSON,performance:{now:()=>now},setInterval:fn=>ticks.push(fn),save:()=>saves++,activity(){},practiceCards:()=>state.cards,activeCardDeck:'library-math-linear-equations'});for(const file of ['flashcard-formats.js','adaptive-core.js','practice-languages.js','catalog-data.js'])vm.runInContext(fs.readFileSync('public/study-assets/'+file,'utf8'),context);state.cards=vm.runInContext('TOPIC_DECKS.find(d=>d.id===activeCardDeck).cards.map(c=>({...c,sourceDeck:activeCardDeck}))',context);const core=window.StudyPractice,card=core.nextCard,language=core.nextLanguage;core.nextCard=args=>(lastCard=card(args));core.nextLanguage=args=>(lastLanguage=language(args));vm.runInContext(fs.readFileSync('public/study-assets/adaptive-ui.js','utf8'),context);return{el,state,window,handlers,context,lastCard:()=>lastCard,lastLanguage:()=>lastLanguage,saves:()=>saves,advance:ms=>{now+=ms;ticks.forEach(fn=>fn())}}}
test('typed answers adapt gradually, cannot be double-graded, and the corner stopwatch works',()=>{const h=setup();h.window.startAdaptive();assert.equal(h.el('#adaptive-question-area').hidden,false);let previous='';for(let i=0;i<3;i++){const q=h.lastCard();assert.notEqual(q.key,previous);previous=q.key;h.el('#adaptive-answer').value=q.answer;h.el('#adaptive-form').onsubmit({preventDefault(){}});const attempts=h.state.practiceProgress['deck:library-math-linear-equations'].attempts;h.el('#adaptive-form').onsubmit({preventDefault(){}});assert.equal(h.state.practiceProgress['deck:library-math-linear-equations'].attempts,attempts);assert(h.el('#adaptive-answer').disabled);h.el('#adaptive-next').onclick()}assert.equal(h.state.practiceProgress['deck:library-math-linear-equations'].level,2);h.el('#adaptive-answer').value='wrong';h.el('#adaptive-form').onsubmit({preventDefault(){}});assert.equal(h.state.practiceProgress['deck:library-math-linear-equations'].level,1);assert(h.el('#adaptive-feedback').textContent.includes('easier'));h.advance(65000);assert.equal(h.el('#mini-clock-time').textContent,'01:05');h.el('#mini-clock-toggle').onclick();h.advance(10000);assert.equal(h.el('#mini-clock-time').textContent,'01:05');h.el('#mini-clock-reset').onclick();assert.equal(h.el('#mini-clock-time').textContent,'00:00');assert(h.saves()>0)});

test('mixed-format adaptive practice shows choices and grades a typed blank',()=>{
 const h=setup();
 vm.runInContext("activeCardDeck='ai-generated'",h.context);
 h.state.cards=[{question:'Which is a planet?',answer:'Earth',format:'multiple-choice',choices:['Moon','Sun','Earth']}];
 h.window.startAdaptive();
 assert(h.el('#adaptive-form').hidden);
 const options=h.el('#adaptive-choices').children;
 assert.equal(options.length,3);
 const correct=options.find(button=>button.textContent==='Earth');
 correct.onclick();
 assert.equal(h.state.known,1);
 assert(options.every(button=>button.disabled));
 correct.onclick();
 assert.equal(h.state.reviews,1);
 h.state.cards=[{question:'Earth is a ____.',answer:'planet',format:'fill-in-the-blank',choices:[]}];
 h.el('#adaptive-next').onclick();
 assert(!h.el('#adaptive-form').hidden);
 assert(h.el('#adaptive-choices').hidden);
 assert.equal(h.el('#adaptive-question').textContent,'Earth is a ____.');
 h.el('#adaptive-answer').value='Planet';
 h.el('#adaptive-form').onsubmit({preventDefault(){}});
 assert.equal(h.state.known,2);
});

test('Both sides tests a vocabulary definition in each direction',()=>{
 const h=setup();
 vm.runInContext("activeCardDeck='ai-vocabulary'",h.context);
 h.el('#card-direction').value='both';
 h.state.cards=[{question:'What is diffusion?',answer:'Movement from high to low concentration',
  format:'recall',term:'diffusion',reversePrompt:'Movement from high to low concentration',reverseAnswer:'diffusion'}];
 h.window.startAdaptive();
 assert.equal(h.lastCard().prompt,'What is diffusion?');
 h.el('#adaptive-answer').value=h.lastCard().answer;
 h.el('#adaptive-form').onsubmit({preventDefault(){}});
 h.el('#adaptive-next').onclick();
 assert.equal(h.lastCard().prompt,'Movement from high to low concentration');
 assert.equal(h.lastCard().answer,'diffusion');
 h.el('#adaptive-answer').value='Diffusion';
 h.el('#adaptive-form').onsubmit({preventDefault(){}});
 assert.equal(h.state.known,2);
});

test('typed practice shows the expected shape and accepts equivalent numeric forms',()=>{
 const h=setup();
 vm.runInContext("activeCardDeck='ai-math'",h.context);
 h.state.cards=[{question:'What is half of one?',answer:'1/2',format:'recall',choices:[]}];
 h.window.startAdaptive();
 assert.match(h.el('#adaptive-instruction').textContent,/decimal or fraction/);
 h.el('#adaptive-answer').value='0.5';
 h.el('#adaptive-form').onsubmit({preventDefault(){}});
 assert.equal(h.state.known,1);
 assert.equal(h.window.StudyCardFormats.matches('0','0.0000000001'),false);
 h.state.cards=[{question:'Water crosses the membrane by ____.',answer:'osmosis',format:'fill-in-the-blank',choices:[]}];
 h.el('#adaptive-next').onclick();
 assert.equal(h.el('#adaptive-instruction').textContent,'Type only the missing word.');
});

test('reverse examples become multiple choice when the set has other example sentences',()=>{
 const h=setup();
 vm.runInContext("activeCardDeck='ai-vocabulary'",h.context);
 h.el('#card-direction').value='back';
 h.state.cards=['diffusion','osmosis','gravity'].map(term=>{
  const sentence='In class we studied '+term+'.';
  return {term,example:sentence,question:'In class we studied ____.',answer:term,
   format:'fill-in-the-blank',reversePrompt:'Recall the example for '+term+'.',reverseAnswer:sentence};
 });
 h.window.startAdaptive();
 assert(h.el('#adaptive-form').hidden);
 assert.match(h.el('#adaptive-instruction').textContent,/Choose the full example sentence/);
 const options=h.el('#adaptive-choices').children;
 assert.equal(options.length,3);
 options.find(option=>option.textContent===h.lastCard().answer).onclick();
 assert.equal(h.state.known,1);
});

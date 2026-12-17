const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
class Element{constructor(tag='div'){this.tag=tag;this.children=[];this.value='';this.dataset={};this.style={};this.listeners={};this.classList={toggle(){}}}append(...n){this.children.push(...n)}replaceChildren(...n){this.children=n}setAttribute(){}scrollIntoView(){}focus(){}reset(){}addEventListener(k,f){this.listeners[k]=f}querySelectorAll(s){return this.children.flatMap(n=>[n,...n.querySelectorAll(s)]).filter(n=>s==='button'?n.tag==='button':true)}click(){this.onclick?.({target:this})}}
function setup(){const nodes=new Map(),el=s=>{if(!nodes.has(s))nodes.set(s,new Element());return nodes.get(s)};el('#card-format').value='recall';const context=vm.createContext({document:{querySelector:el,querySelectorAll:()=>[],createElement:tag=>new Element(tag),dispatchEvent(){},body:new Element()},window:{studyInitialState:{tasks:[],cards:[],notes:'',sessions:0},queueStudySave(){}},Date,Math,Map,Set,JSON,Number,String,setTimeout(){},setInterval(){},CustomEvent:function(){}});for(const file of ['catalog-data.js','tasks-core.js','flashcard-formats.js','app.js','catalog-ui.js'])vm.runInContext(fs.readFileSync('public/study-assets/'+file,'utf8'),context);return{context,el,run:code=>vm.runInContext(code,context)}}
test('catalog has complete, unique starter decks across all nine subjects',()=>{const h=setup();assert.equal(h.run('TOPIC_DECKS.length'),132);assert.equal(h.run('TOPIC_DECKS.reduce((n,d)=>n+d.cards.length,0)'),429);assert.equal(h.run('new Set(TOPIC_DECKS.map(d=>d.id)).size'),132);assert.equal(h.run('new Set(TOPIC_DECKS.map(d=>d.subject)).size'),9);assert(h.run('TOPIC_DECKS.every(d=>d.title&&d.level&&d.cards.length>=3&&d.cards.every(c=>c.question&&c.answer))'))});
test('subject/level/search filters and topic preview work',()=>{const h=setup();h.el('#deck-subject').value='ELA';h.el('#deck-subject').listeners.change();assert(h.el('#deck-results-count').textContent.startsWith('16 topics'));h.el('#deck-search').value='essay';h.el('#deck-search').listeners.input();assert(h.el('#deck-results').children.length>0);h.el('#deck-results').children[0].querySelectorAll('button').find(b=>b.textContent==='Preview').click();assert.equal(h.el('#deck-preview').hidden,false);h.el('#deck-search').value='a_topic_that_does_not_exist';h.el('#deck-search').listeners.input();assert.equal(h.el('#deck-results').children.length,0);assert(h.el('#deck-results-count').textContent.includes('No matching'))});
test('adding is deduplicated, practice stays on the chosen deck, and deleted cards can be restored',()=>{const h=setup();function add(query){h.el('#deck-subject').value='Math';h.el('#deck-search').value=query;h.el('#deck-search').listeners.input();const button=h.el('#deck-results').children[0].querySelectorAll('button').find(b=>b.textContent==='Add & practice ↗'||b.textContent==='Practice ↗');button.click()}
add('Fractions');assert.equal(h.run('state.cards.length'),3);assert.equal(h.run('practiceCards().length'),3);add('Fractions');assert.equal(h.run('state.cards.length'),3);add('Linear equations');assert.equal(h.run('state.cards.length'),6);assert.equal(h.run('practiceCards().length'),3);assert(h.run('practiceCards().every(c=>c.sourceDeck===activeCardDeck)'));h.el('#delete-card').click();assert.equal(h.run('state.cards.length'),5);assert.equal(h.run('practiceCards().length'),2);add('Linear equations');assert.equal(h.run('state.cards.length'),6);assert.equal(h.run('practiceCards().length'),3);h.el('#question').value='My own question';h.el('#answer').value='My own answer';h.el('#card-form').onsubmit({preventDefault(){},target:{reset(){}}});assert.equal(h.run('state.cards.length'),7);assert.equal(h.run('activeCardDeck'),'');assert.equal(h.run('practiceCards().length'),7)});

test('selecting a generated set directly activates only its cards and displays the renamed title',()=>{
 const h=setup();
 h.run("state.generatedStudy=[{id:'generated',title:'Photosynthesis review'}];state.cards=[{sourceDeck:'other',sourceTitle:'Other deck',question:'Other?',answer:'Other'},{sourceDeck:'generated',sourceTitle:'Old title',question:'What powers photosynthesis?',answer:'Sunlight'}]");
 assert.equal(h.run("selectPracticeDeck('generated')"),true);
 assert.equal(h.run('practiceCards().length'),1);
 assert.equal(h.run('practiceCards()[0].question'),'What powers photosynthesis?');
 assert.equal(h.el('#practice-set').value,'generated');
 assert.equal(h.el('#practice-heading').textContent,'Practice · Photosynthesis review');
 assert.equal(h.el('#practice-current-deck').textContent,'Photosynthesis review · 1 card');
 assert.equal(h.run("selectPracticeDeck('missing')"),false);
 assert.equal(h.el('#practice-set').value,'generated');
});

test('generated cards are visible in Saved flashcards even while All my cards is selected',()=>{
 const h=setup();
 h.run("state.generatedStudy=[{id:'generated',title:'Biology set'}];state.cards=[{sourceDeck:'generated',question:'What is osmosis?',answer:'Water crossing a membrane'},{question:'My custom card?',answer:'A custom answer'}];renderCard()");
 assert.equal(h.el('#practice-set').value,'');
 const sets=h.el('#saved-flashcard-sets').children;
 assert.equal(sets[0].children[0].children[0].textContent,'Biology set');
 assert(sets[0].open);
 assert(sets[0].querySelectorAll('summary').some(node=>node.textContent==='What is osmosis?'));
 assert(sets[0].querySelectorAll('p').some(node=>node.textContent==='Water crossing a membrane'));
});

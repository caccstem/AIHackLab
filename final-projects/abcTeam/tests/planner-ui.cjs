const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {webcrypto}=require('node:crypto');

const submitEvent={preventDefault(){}};
const settle=()=>new Promise(setImmediate);
function setup(){
 const nodes=new Map();
 function node(tag){
  return {
   tag,value:'',children:[],dataset:{},attributes:{},hidden:false,parentNode:null,
   append(...values){
    for(const value of values){
     value.remove();
     this.children.push(value);
     value.parentNode=this;
    }
   },
   remove(){
    if(!this.parentNode)return;
    const siblings=this.parentNode.children;
    siblings.splice(siblings.indexOf(this),1);
    this.parentNode=null;
   },
   replaceChildren(){for(const child of [...this.children])child.remove()},
   setAttribute(key,value){this.attributes[key]=value},
   focus(){},
   querySelector(){return node('button')},
   querySelectorAll(){return []},
   closest(selector){
    if(selector!=='.planner-list-section')return null;
    for(let current=this;current;current=current.parentNode){
     if(current.className==='planner-list-section')return current;
    }
    return null;
   },
   reset(){
    for(const id of ['task-title','task-subject','task-assignee','task-date','task-time',
     'task-description','task-repeat','task-estimate'])get(id).value='';
   },
  };
 }
 const get=id=>{
  if(!nodes.has(id))nodes.set(id,node('div'));
  return nodes.get(id);
 };
 let saves=0;
 const state={tasks:[{id:42,title:'Original assignment',subject:'Math',due:'2026-12-10',done:true}]};
 const window={confirm:()=>false,studyStudent:{id:'alice',username:'alice',name:'Alice'},addEventListener(){}};
 const document={getElementById:get,createElement:node,body:{dataset:{}},addEventListener(){},hidden:false};
 const context=vm.createContext({window,state,document,navigator:{onLine:false},Intl,crypto:webcrypto,
  save(){saves++},go(){},setInterval(){}});
 get('task-filter').value='all';
 for(const script of ['tasks-core','planner'])vm.runInContext(fs.readFileSync('public/study-assets/'+script+'.js','utf8'),context);
 return {
  get,state,window,saves:()=>saves,
  section(index){
   const [header,body]=get('task-list-sections').children[index].children;
   const [settings,tasks,add,composer]=body.children;
   return {heading:header.children[0].children[0],edit:header.children[1].children[0],remove:header.children[1].children[1],body,settings,tasks,add,composer};
  },
  create(name){get('task-list-name').value=name;get('task-list-create').onsubmit(submitEvent)},
  async submit(){get('task-form').onsubmit(submitEvent);await settle()},
 };
}
test('existing tasks remain editable without resetting completion',async()=>{
 const h=setup();
 assert.equal(h.state.taskLists[0].name,'My tasks');
 assert.equal(h.state.tasks[0].assignee,'Me');
 h.section(0).tasks.children[0].children[2].children[0].onclick();
 h.get('task-title').value='Edited assignment';
 h.get('task-assignee').value='Jamie';
 h.get('task-description').value='Show all steps';
 h.get('task-time').value='17:30';
 await h.submit();
 const task=h.state.tasks[0];
 assert.equal(task.id,42);
 assert.equal(task.done,true);
 assert.equal(task.title,'Edited assignment');
 assert.equal(task.assignee,'Jamie');
 assert.equal(task.description,'Show all steps');
 assert.equal(task.dueTime,'17:30');
 assert(task.dueZone);
 assert(h.saves()>0);
});
test('independent list headings collapse, rename, and accept tasks directly',async()=>{
 const h=setup();
 h.create('Science');
 const science=h.section(1);
 assert.equal(science.heading.textContent,'Science (0 to do)');
 assert.equal(science.body.hidden,false);
 science.heading.onclick();
 assert.equal(science.body.hidden,true);
 assert.equal(science.heading.attributes['aria-expanded'],'false');
 assert.equal(h.section(0).body.hidden,false);
 science.edit.onclick();
 assert.equal(science.body.hidden,false);
 assert.equal(h.get('task-list-settings').parentNode,science.settings);
 h.get('task-list-rename-value').value='Lab work';
 h.get('task-list-rename').onsubmit(submitEvent);
 await settle();
 assert.equal(science.heading.textContent,'Lab work (0 to do)');
 science.add.onclick();
 assert.equal(h.get('task-form').parentNode,science.composer);
 h.get('task-title').value='Experiment';
 h.get('task-time').value='15:00';
 await h.submit();
 assert.equal(h.state.tasks[1].listId,h.state.taskLists[1].id);
 assert.match(h.state.tasks[1].due,/^\d{4}-\d{2}-\d{2}$/);
 assert.equal(science.heading.textContent,'Lab work (1 to do)');
 science.tasks.children[0].children[2].children[0].onclick();
 h.get('task-target-list').value='default';
 await h.submit();
 assert.equal(h.state.tasks[1].listId,'default');
 assert.equal(h.section(0).tasks.children.length,2);
});
test('monthly repeat carries the original day and creates only one successor',async()=>{
 const h=setup();
 h.section(0).add.onclick();
 h.get('task-title').value='Month-end review';
 h.get('task-repeat').value='monthly';
 await h.submit();
 assert.equal(h.state.tasks.length,1);
 h.get('task-date').value='2027-01-31';
 h.get('task-estimate').value='45';
 await h.submit();
 async function toggle(date,done){
  const row=h.section(0).tasks.children.find(row=>row.children[1]?.children[1]?.textContent.includes(date));
  const checkbox=row.children[0];
  checkbox.checked=done;
  await checkbox.onchange();
 }
 await toggle('2027-01-31',true);
 await toggle('2027-01-31',false);
 await toggle('2027-01-31',true);
 assert.equal(h.state.tasks.filter(task=>task.due==='2027-02-28').length,1);
 await toggle('2027-02-28',true);
 assert.equal(h.state.tasks.find(task=>task.due==='2027-03-31').estimateMinutes,45);
});
test('deleting a list requires confirmation and removes only its tasks',async()=>{
 const h=setup();
 h.create('Science');
 h.section(1).add.onclick();
 h.get('task-title').value='Experiment';
 await h.submit();
 await h.section(0).remove.onclick();
 assert.equal(h.state.taskLists.length,2);
 h.window.confirm=()=>true;
 await h.section(0).remove.onclick();
 assert.equal(h.state.taskLists[0].name,'Science');
 assert.equal(h.state.tasks[0].title,'Experiment');
 assert.equal(h.get('task-list-sections').children.length,1);
 await h.section(0).remove.onclick();
 assert.equal(h.state.taskLists.length,0);
 assert.equal(h.state.tasks.length,0);
 assert.equal(h.get('task-list-sections').children.length,0);
});

'use strict';
(()=>{
const el=id=>document.getElementById(id),zone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC',me=window.studyStudent;
state.taskLists=Array.isArray(state.taskLists)?state.taskLists.filter(l=>l&&typeof l.id==='string'&&typeof l.name==='string'):[{id:'default',name:'My tasks'}];if(!state.taskLists.length&&state.tasks.length)state.taskLists.push({id:'default',name:'My tasks'});state.sharedTaskCache=state.sharedTaskCache&&typeof state.sharedTaskCache==='object'?state.sharedTaskCache:{};
for(const task of state.tasks){task.listId=state.taskLists.some(l=>l.id===task.listId)?task.listId:state.taskLists[0].id;task.description=typeof task.description==='string'?task.description:'';task.assignee=typeof task.assignee==='string'?task.assignee:'Me';task.dueTime=task.dueTime||'';task.dueZone=task.dueZone||zone}
let selected=state.selectedTaskList||'default',summaries=[],shared=null,editing=null,busy=false,loading=false;
let formOpen=false,settingsOpen=false;
const sections=new Map();
const remote=()=>selected.startsWith('shared:'),remoteId=()=>selected.slice(7),online=()=>navigator.onLine&&!window.studyOfflinePage;
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
function status(text){el('planner-status').textContent=text}
function currentLocal(){return state.taskLists.find(l=>l.id===selected)||state.taskLists[0]}
function currentTasks(){return remote()?(shared?.tasks||[]):state.tasks.filter(t=>t.listId===selected)}
function roster(){return shared?[shared.owner,...shared.members.filter(m=>m.status==='active')]:[]}
function timeOverdue(task){if(task.done||!task.due)return false;try{const values=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:task.dueZone||zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(p=>[p.type,p.value]));const now=values.year+'-'+values.month+'-'+values.day+'T'+values.hour+':'+values.minute;return task.due+'T'+(task.dueTime||'23:59')<now}catch{return false}}
async function api(body,id){if(!online())throw Error('Connect to the online app to change shared lists. Personal lists work offline.');const response=await fetch('/api/task-lists'+(id?'?id='+encodeURIComponent(id):''),body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});const value=await response.json();if(!response.ok){const error=Error(value.error||'Could not load lists');error.status=response.status;throw error}return value}
function cache(list){const old=JSON.stringify(state.sharedTaskCache[list.id]);state.sharedTaskCache[list.id]=list;if(old!==JSON.stringify(list))save()}
function resetForm(){
 editing=null;
 formOpen=false;
 el('task-form').reset();
 el('task-assignee').value=remote()?'@'+me.username:'Me';
 el('task-save').textContent='Add task';
 el('task-date').required=false;
 el('task-move-field').hidden=true;
}
function lists(){
 const known=new Map(summaries.filter(list=>list.status!=='invited').map(list=>[list.id,list.name]));
 if(!online())for(const list of Object.values(state.sharedTaskCache))if(list?.id)known.set(list.id,list.name);
 return [...state.taskLists,...Array.from(known,([id,name])=>({id:'shared:'+id,name}))];
}
function renderLists(){
 if(!lists().some(list=>list.id===selected)){
  resetForm();
  settingsOpen=false;
  selected=state.taskLists[0]?.id||lists()[0]?.id||'default';
  shared=remote()?state.sharedTaskCache[remoteId()]||null:null;
 }
 state.selectedTaskList=selected;
}
function button(label,action){
 const control=node('button',label);
 control.type='button';
 control.onclick=action;
 return control;
}
function selectList(id){
 if(selected===id)return;
 resetForm();
 settingsOpen=false;
 selected=id;
 state.selectedTaskList=id;
 shared=remote()?state.sharedTaskCache[remoteId()]||null:null;
}
function listIcon(label,paths,action){
 const control=button('',action);
 control.className='planner-list-icon';
 control.title=label;
 control.setAttribute('aria-label',label);
 control.innerHTML='<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>';
 return control;
}
async function deleteList(id){
 const local=state.taskLists.find(list=>list.id===id);
 const detail=id.startsWith('shared:')?state.sharedTaskCache[id.slice(7)]:null;
 if(busy||!local&&(!detail?.canManage||!online()))return;
 const name=local?.name||detail.name;
 if(!window.confirm('Delete “'+name+'” and all its tasks'+(detail?' for everyone':'')+'?'))return;
 await run(async()=>{
  if(detail){
   await api({action:'deleteList',list:detail.id,revision:detail.revision});
   delete state.sharedTaskCache[detail.id];
   summaries=summaries.filter(list=>list.id!==detail.id);
  }else{
   state.taskLists=state.taskLists.filter(list=>list.id!==id);
   state.tasks=state.tasks.filter(task=>task.listId!==id);
  }
  for(const controlId of ['task-list-settings','task-form']){
   const control=el(controlId);
   if(control.closest('.planner-list-section')===sections.get(id)?.root)control.hidden=true;
  }
  renderLists();
  save();
  status('List deleted.');
 });
 el('task-list-name').focus();
}
function createSection(list){
 const root=node('section');
 root.className='planner-list-section';
 const header=node('div');
 header.className='planner-list-header';
 const heading=node('h3');
 const body=node('div');
 body.className='planner-list-body';
 body.id='planner-list-body-'+list.id;
 body.hidden=list.id!==selected;
 const toggle=button(list.name,()=>{
  body.hidden=!body.hidden;
  toggle.setAttribute('aria-expanded',String(!body.hidden));
 });
 toggle.className='planner-list-toggle';
 toggle.setAttribute('aria-controls',body.id);
 toggle.setAttribute('aria-expanded',String(!body.hidden));
 const edit=listIcon('Edit list','<path d="m15 5 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20z"/>',()=>{
  selectList(list.id);
  settingsOpen=!settingsOpen;
  expandSection(list.id);
  render();
  if(settingsOpen&&!el('task-list-rename').hidden)el('task-list-rename-value').focus();
 });
 const remove=listIcon('Delete list','<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',()=>deleteList(list.id));
 remove.className+=' planner-delete-list';
 const actions=node('div');
 actions.className='planner-list-icons';
 actions.append(edit,remove);
 const settings=node('div');
 const composer=node('div');
 const tasks=node('div');
 const add=button('+ Add task',()=>{
  selectList(list.id);
  resetForm();
  formOpen=true;
  render();
  el('task-title').focus();
 });
 add.className='planner-add-task';
 heading.append(toggle);
 header.append(heading,actions);
 body.append(settings,tasks,add,composer);
 root.append(header,body);
 el('task-list-sections').append(root);
 return {root,body,toggle,edit,remove,settings,composer,tasks,add};
}
function expandSection(id){
 const section=sections.get(id);
 if(!section)return;
 section.body.hidden=false;
 section.toggle.setAttribute('aria-expanded','true');
}
el('task-repeat').onchange=()=>{el('task-date').required=!!el('task-repeat').value};
function renderMembers(){const box=el('task-list-members');box.replaceChildren();if(!shared||!remote())return;box.append(node('p','Owner: @'+shared.owner.username));for(const member of shared.members){const row=node('div');row.className='list-member';row.append(node('span','@'+member.username+(member.status==='invited'?' · invited':'')));if(shared.canManage){const remove=node('button','Remove access');remove.type='button';remove.disabled=!online();remove.onclick=()=>run(async()=>{const value=await api({action:'remove',list:shared.id,peer:member.id});shared=value.list;cache(shared);render();status('Access removed.')}) ;row.append(remove)}box.append(row)}}
function render(){for(const control of el('planner').querySelectorAll('button,input,select,textarea')){if(!control.closest?.('[data-study-calendar]'))control.disabled=busy;}const sharedMode=remote(),readOnly=sharedMode&&!online(),canManage=!sharedMode||shared?.canManage;if(document.activeElement!==el('task-list-rename-value'))el('task-list-rename-value').value=sharedMode?shared?.name||'':currentLocal()?.name||'';el('task-list-rename').hidden=!canManage;el('task-sharing').hidden=!canManage;el('task-list-leave').hidden=!sharedMode||!!shared?.canManage;el('task-list-leave').disabled=!online()||busy;el('task-list-share').querySelector('button').disabled=!online()||busy;el('task-list-rename').querySelector('button').disabled=busy||sharedMode&&!online();for(const input of el('task-form').querySelectorAll('input,select,textarea,button'))input.disabled=readOnly||busy;el('task-list-info').textContent=sharedMode?(readOnly?'Downloaded shared list · read only offline. Connect to the online app to edit.':'Shared list · everyone who joins can edit tasks.'):'Personal list · only you can see it.';el('task-time-hint').textContent='Times use '+zone+'. A time without a date defaults to today. No time means end of that day.';const options=el('task-assignees');options.replaceChildren();for(const user of sharedMode?roster():[{username:'Me'}]){const option=node('option');option.value=sharedMode?'@'+user.username:'Me';options.append(option)}el('task-assignee').placeholder=sharedMode?'@username or leave unassigned':'Me';renderMembers();
renderSections();
// The dashboard shows personal tasks from every personal list.
const quick=el('quick-tasks');quick.replaceChildren();const upcoming=state.tasks.filter(t=>!t.done).sort(window.StudyTasks.compare).slice(0,3);if(!upcoming.length)quick.append(node('p','All caught up. Add your next task in Tasks & planner.'));for(const task of upcoming){const button=node('button',task.title+(task.due?' · '+task.due:''));button.type='button';button.className='quick-planner-task';button.onclick=()=>{if(busy)return;go('planner');selectList(task.listId);expandSection(task.listId);render()};quick.append(button)}el('task-stat').textContent=state.tasks.filter(t=>t.done).length;el('session-stat').textContent=state.sessions;el('growth-stat').textContent=state.sessions>=10?'Growing grove':state.sessions>=3?'Sprout':'Seedling'}
function renderSections(){
 const all=lists();
 const ids=new Set(all.map(list=>list.id));
 for(const [id,section] of sections){
  if(ids.has(id))continue;
  // Keep the reusable controls connected while removing an old list section.
  for(const controlId of ['task-form','task-list-settings']){
   const control=el(controlId);
   if(control.closest('.planner-list-section')===section.root)el('planner').append(control);
  }
  section.root.remove();
  sections.delete(id);
 }
 const filter=el('task-filter').value;
 for(const list of all){
  const section=sections.get(list.id)||createSection(list);
  sections.set(list.id,section);
  const isShared=list.id.startsWith('shared:');
  const detail=isShared?state.sharedTaskCache[list.id.slice(7)]:null;
  const editable=!isShared||online()&&!!detail;
  const tasks=(isShared?detail?.tasks||[]:state.tasks.filter(task=>task.listId===list.id))
   .slice().sort((a,b)=>window.StudyTasks.compare(a,b)||(a.dueTime||'23:59').localeCompare(b.dueTime||'23:59'));
  const pending=tasks.filter(task=>!task.done).length;
  section.toggle.textContent=list.name+(isShared?' · Shared':'')+' ('+pending+' to do)';
  section.edit.disabled=busy||isShared&&!detail;
  section.remove.hidden=isShared&&!detail?.canManage;
  section.remove.disabled=busy||isShared&&!online();
  section.edit.setAttribute('aria-expanded',String(list.id===selected&&settingsOpen));
  section.add.disabled=busy||!editable;
  section.add.hidden=list.id===selected&&formOpen;
  if(list.id===selected){
   const form=el('task-form'),settings=el('task-list-settings');
   if(form.parentNode!==section.composer)section.composer.append(form);
   if(settings.parentNode!==section.settings)section.settings.append(settings);
   form.hidden=!formOpen;
   settings.hidden=!settingsOpen;
  }
  const shown=tasks.filter(task=>filter==='active'?!task.done:filter==='done'?task.done:true);
  section.tasks.replaceChildren();
  if(!shown.length){
   const message=isShared&&!detail?'Loading shared tasks…':!tasks.length?'No tasks yet.':filter==='done'?'No completed tasks yet.':'All caught up!';
   section.tasks.append(node('p',message));
  }
  for(const task of shown)section.tasks.append(taskRow(list.id,task,detail,editable));
 }
}
function taskRow(listId,task,detail,editable){
 const row=node('article');
 row.className='task planner-task'+(task.done?' done':'');
 const check=node('input');
 check.type='checkbox';
 check.checked=task.done;
 check.disabled=!editable||busy;
 check.setAttribute('aria-label','Mark '+task.title+(task.done?' incomplete':' complete'));
 check.onchange=()=>change(listId,'toggleTask',task,{done:check.checked});
 const copy=node('div');
 copy.className='task-copy';
 copy.append(node('strong',task.title));
 const person=detail&&[detail.owner,...detail.members].find(user=>user.id===task.assignee);
 const assignee=task.assignee?(detail?(person?'@'+person.username:'Former member'):task.assignee):'Unassigned';
 const parts=[task.subject,assignee];
 if(task.due)parts.push(task.due+(task.dueTime?' · '+task.dueTime+' ('+(task.dueZone||zone)+')':''));
 if(task.estimateMinutes)parts.push(task.estimateMinutes+' min estimated');
 if(task.repeat)parts.push(({daily:'Daily',weekdays:'Weekdays',weekly:'Weekly',monthly:'Monthly'})[task.repeat]);
 if(timeOverdue(task))parts.push('Overdue');
 copy.append(node('small',parts.filter(Boolean).join(' · ')));
 if(task.description){
  const description=node('p',task.description);
  description.className='task-description';
  copy.append(description);
 }
 const actions=node('div');
 actions.className='planner-row-actions';
 const edit=button('Edit',()=>{
  selectList(listId);
  editing=String(task.id);
  formOpen=true;
  el('task-title').value=task.title;
  el('task-subject').value=task.subject||'';
  el('task-date').value=task.due||'';
  el('task-time').value=task.dueTime||'';
  el('task-estimate').value=task.estimateMinutes||'';
  el('task-description').value=task.description||'';
  el('task-assignee').value=detail?(person?'@'+person.username:''):task.assignee||'';
  el('task-repeat').value=task.repeat||'';
  el('task-repeat').onchange();
  el('task-save').textContent='Save changes';
  render();
  el('task-title').focus();
 });
 edit.disabled=!editable||busy;
 edit.setAttribute('aria-label','Edit '+task.title);
 const remove=button('×',()=>change(listId,'deleteTask',task));
 remove.className='delete';
 remove.disabled=!editable||busy;
 remove.setAttribute('aria-label','Delete '+task.title);
 actions.append(edit,remove);
 row.append(check,copy,actions);
 return row;
}
async function run(work){if(busy)return;busy=true;render();try{await work()}catch(error){status(error.message);if(error.status===409&&remote()){try{const value=await api(null,remoteId());shared=value.list;cache(shared);status('This list changed. Your form is preserved. Review the latest tasks, then save again.')}catch{}}}finally{busy=false;render()}}
async function change(listId,action,task,extra={}){
 await run(async()=>{
  if(listId.startsWith('shared:')){
   const detail=state.sharedTaskCache[listId.slice(7)];
   try{
    const value=await api({action,list:detail.id,revision:detail.revision,task:String(task.id),...extra});
    if(selected===listId)shared=value.list;
    cache(value.list);
   }catch(error){
    if(error.status===409&&selected!==listId){
     const value=await api(null,detail.id);
     cache(value.list);
    }
    throw error;
   }
  }else{
   if(action==='deleteTask')state.tasks=state.tasks.filter(t=>t!==task);
   else{
    if(extra.done&&!task.done&&!task.nextOccurrenceCreated){
     const due=window.StudyTasks.nextDue(task.due,task.repeat,task.repeatDay);
     if(due){
      state.tasks.push({...task,id:crypto.randomUUID(),due,done:false,nextOccurrenceCreated:false});
      task.nextOccurrenceCreated=true;
     }
    }
    task.done=extra.done;
   }
   save();
  }
  if(action==='deleteTask'&&selected===listId&&editing===String(task.id))resetForm();
  status(action==='deleteTask'?'Task removed.':'Task updated.');
 });
}
async function refresh(force=false){if(loading||busy&&!force||!online())return;loading=true;try{const value=await api();summaries=value.lists;const allowed=new Set(summaries.filter(l=>l.status!=='invited').map(l=>l.id));for(const id of Object.keys(state.sharedTaskCache))if(!allowed.has(id))delete state.sharedTaskCache[id];renderLists();const box=el('task-invitations');box.replaceChildren();for(const invitation of summaries.filter(l=>l.status==='invited')){const row=node('div');row.className='list-invitation';row.append(node('span',invitation.name+' · invitation from @'+invitation.ownerUsername));for(const action of ['accept','decline']){const button=node('button',action==='accept'?'Join list':'Decline');button.type='button';button.onclick=()=>run(async()=>{await api({action,list:invitation.id});loading=false;await refresh(true);if(action==='accept'){selectList('shared:'+invitation.id);expandSection(selected)}});row.append(button)}box.append(row)}render();await Promise.allSettled([...allowed].map(async id=>{
 const baseline=state.sharedTaskCache[id];
 const {list}=await api(null,id);
 if(busy&&!force||state.sharedTaskCache[id]!==baseline)return;
 if(selected==='shared:'+id)shared=list;
 cache(list);
 }));render()}catch(error){status(error.message)}finally{loading=false}}
el('task-filter').onchange=render;
el('task-cancel-edit').onclick=()=>{resetForm();render();sections.get(selected)?.add.focus()};
el('task-list-create').onsubmit=event=>{
 event.preventDefault();
 const name=el('task-list-name').value.trim();
 if(!name||busy)return;
 const list={id:crypto.randomUUID(),name};
 state.taskLists.push(list);
 el('task-list-name').value='';
 render();
 expandSection(list.id);
 save();
 status('List created.');
};
el('task-list-rename').onsubmit=event=>{event.preventDefault();const name=el('task-list-rename-value').value.trim()||'New list';void run(async()=>{if(remote()){const value=await api({action:'rename',list:shared.id,revision:shared.revision,name});shared=value.list;cache(shared);summaries=summaries.map(l=>l.id===shared.id?{...l,name}:l)}else{currentLocal().name=name;save()}renderLists();status('List renamed.')})};
el('task-form').onsubmit=event=>{
 event.preventDefault();
 const title=el('task-title').value.trim();
 if(!title||busy)return;
 const old=currentTasks().find(task=>String(task.id)===editing);
 const now=new Date(),today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
 const dueTime=el('task-time').value;
 const repeat=el('task-repeat').value,date=el('task-date').value;
 if(repeat&&!date){status('Choose a due date for this repeating task.');el('task-date').focus();return}
 const repeatDay=repeat==='monthly'?(old?.repeat===repeat&&old.due===date?old.repeatDay||Number(date.slice(8)):Number(date.slice(8))):0;
 const task={id:old?old.id:crypto.randomUUID(),title,subject:el('task-subject').value.trim(),
  description:el('task-description').value.trim(),assignee:el('task-assignee').value.trim()||(remote()?'':'Me'),
  due:date||(dueTime?today:''),dueTime,repeat,repeatDay,nextOccurrenceCreated:old?.nextOccurrenceCreated||false,estimateMinutes:Number(el('task-estimate').value)||0,
  dueZone:old?.dueZone||zone,done:old?.done||false,
  listId:old&&!remote()?el('task-target-list').value||selected:selected};
 void run(async()=>{
  if(remote()){
   if(!shared)throw Error('Load the shared list first.');
   const value=await api({action:editing?'editTask':'addTask',list:shared.id,revision:shared.revision,
    task:{...task,id:String(task.id),assignee:roster().find(user=>user.username===task.assignee.replace(/^@/,'').toLowerCase())?.id||task.assignee}});
   shared=value.list;cache(shared);
  }else{
   if(old)Object.assign(old,task);else state.tasks.push(task);
   if(task.listId!==selected)expandSection(task.listId);
   save();
  }
  resetForm();status(old?'Task updated.':'Task added.');
 });
};
el('task-list-share').onsubmit=event=>{event.preventDefault();const username=el('task-share-username').value.trim();void run(async()=>{if(remote()){const value=await api({action:'invite',list:shared.id,username});shared=value.list;cache(shared)}else{const local=currentLocal(),tasks=currentTasks().map(t=>({...t,id:String(t.id),assignee:t.assignee==='Me'||t.assignee===me.name||t.assignee==='@'+me.username?me.id:''}));local.shareAttemptId=local.shareAttemptId||crypto.randomUUID();save();const value=await api({action:'create',id:local.shareAttemptId,name:local.name,tasks,username});shared=value.list;cache(shared);delete local.shareAttemptId;state.tasks=state.tasks.filter(t=>t.listId!==local.id);if(local.id!=='default')state.taskLists=state.taskLists.filter(l=>l.id!==local.id);selected='shared:'+shared.id;state.selectedTaskList=selected;save()}el('task-share-username').value='';loading=false;await refresh(true);resetForm();renderLists();expandSection(selected);status('Invitation sent. Your friend can join from Tasks & planner.')})};
el('task-list-leave').onclick=()=>run(async()=>{await api({action:'leave',list:shared.id});delete state.sharedTaskCache[shared.id];selected=state.taskLists[0]?.id||'default';shared=null;settingsOpen=false;save();resetForm();await refresh(true);renderLists();status('You left the shared list.')});el('task-list-refresh').onclick=()=>{void refresh()};
window.renderPlanner=render;document.addEventListener('study-tab-change',event=>{if(event.detail.tab==='planner'){render();void refresh()}});setInterval(()=>{if(document.body.dataset.activeTab==='planner'&&!document.hidden&&!editing&&!busy)void refresh()},10000);window.addEventListener('online',()=>{render();void refresh()});window.addEventListener('offline',render);renderLists();if(remote())shared=state.sharedTaskCache[remoteId()]||null;resetForm();render();void refresh();
})();

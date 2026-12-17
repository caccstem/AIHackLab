'use strict';
(()=>{
const {STEP,DAY,categories,localDate,dateAfter,weekday,parseTime,clock,blockParts,conflicts,availability,localDeadline,buildPlan}=window.StudyScheduleCore;
const el=id=>document.getElementById(id);
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const schedule=el('my-schedule'),calendar=document.createElement('section');
const now=new Date(),today=localDate(now),zone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
let selectedDate=today,month=today.slice(0,7)+'-01',selectedCell={day:0,start:480},editingBlock=null,editingEvent=null;
let gridInitialized=false,lastCalendarState='';

const dateField=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'));
state.scheduleBlocks=Array.isArray(state.scheduleBlocks)?state.scheduleBlocks.filter(block=>
 block&&typeof block.id==='string'&&Object.hasOwn(categories,block.type)&&
 Number.isInteger(block.day)&&block.day>=0&&block.day<7&&Number.isInteger(block.start)&&Number.isInteger(block.end)&&
 block.start>=0&&block.start<DAY&&block.end>=0&&block.end<=DAY&&block.start!==block.end&&
 block.start%STEP===0&&block.end%STEP===0).slice(0,600):[];
state.scheduleEvents=Array.isArray(state.scheduleEvents)?state.scheduleEvents.filter(event=>
 event&&typeof event.id==='string'&&dateField(event.date)&&typeof event.title==='string').slice(0,300):[];

const make=(tag,text='')=>{const node=document.createElement(tag);node.textContent=text;return node};
function button(label,action){
 const node=make('button',label);
 node.type='button';node.onclick=action;return node;
}
function showDate(date,options){return new Intl.DateTimeFormat(window.studyLocale||undefined,{...options,timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'))}
function rangeLabel(start,end){return clock(start)+'–'+clock(end)}
schedule.innerHTML=`
 <div class="schedule-heading"><div><h2>My Schedule</h2><p class="muted">Build your recurring week. Add classes, travel, and sleep, then mark time you can study as Available.</p></div><button type="button" class="primary" id="schedule-add-block">Add time block</button></div>
 <div class="schedule-legend" aria-label="Schedule categories"></div>
 <div class="schedule-grid-scroll"><div id="schedule-grid" role="grid" aria-label="Recurring weekly schedule in 15-minute intervals"></div></div>
 <p class="muted">Drag over empty slots to select a time range, or use Add time block to type the times. Click an existing block to edit it.</p>
 <section class="schedule-live"><div class="schedule-heading"><div><h3>Study plan</h3><p class="muted">Automatically find study time for unfinished tasks within your available blocks.</p></div><button type="button" id="schedule-live-toggle"></button></div><div id="schedule-live-items"></div></section>
 <dialog id="schedule-block-dialog" class="schedule-dialog"><form id="schedule-block-form">
  <h3>Weekly time block</h3>
  <label>Day<select name="day"></select></label>
  <div class="schedule-times"><label>Start<input name="start" type="time" step="900" required></label><label>End<input name="end" type="time" step="900" required></label></div>
  <small>An end time before the start time continues into the next day.</small>
  <label>Category<select name="category"></select></label>
  <label>Name<input name="title" maxlength="80" placeholder="e.g. Biology"></label>
  <label>Details<textarea name="details" rows="2" maxlength="500"></textarea></label>
  <p role="status" id="schedule-block-status"></p><div class="schedule-actions"><button class="primary" type="submit">Save block</button><button type="button" id="schedule-remove-block" hidden>Delete block</button><button type="button" id="schedule-dismiss-block">Cancel</button></div>
 </form></dialog>`;
calendar.dataset.studyCalendar='';
calendar.className='planner-calendar';
calendar.innerHTML=`
 <div class="schedule-heading"><div><h3>Calendar</h3><p class="muted">See deadlines and add exams, appointments, or other one-time events.</p></div><button type="button" id="planner-event-add" class="primary">Add event</button></div>
 <div class="calendar-navigation"><button type="button" id="calendar-prev" aria-label="Previous month">‹</button><h4 id="calendar-month" aria-live="polite"></h4><button type="button" id="calendar-next" aria-label="Next month">›</button><button type="button" id="calendar-today">Today</button></div>
 <div id="calendar-grid" class="calendar-grid" aria-label="Month calendar"></div><section id="calendar-day" aria-live="polite"></section>
 <dialog id="schedule-event-dialog" class="schedule-dialog"><form id="schedule-event-form">
  <h3>Calendar event</h3><label>Name<input name="title" maxlength="80" required></label>
  <label>Category<select name="category"><option>Event</option><option>Exam</option><option>Deadline</option></select></label>
  <label>Date<input name="date" type="date" required></label>
  <label class="schedule-check"><input name="allDay" type="checkbox"> All day</label>
  <div class="schedule-times"><label>Start<input name="start" type="time" required></label><label>End<input name="end" type="time" required></label></div>
  <label>Details<textarea name="details" rows="2" maxlength="500"></textarea></label>
  <p role="status" id="schedule-event-status"></p><div class="schedule-actions"><button class="primary" type="submit">Save event</button><button type="button" id="schedule-remove-event" hidden>Delete event</button><button type="button" id="schedule-dismiss-event">Cancel</button></div>
 </form></dialog>`;
el('planner').append(calendar);

const grid=el('schedule-grid'),blockForm=el('schedule-block-form'),blockDialog=el('schedule-block-dialog');
const eventForm=el('schedule-event-form'),eventDialog=el('schedule-event-dialog');
days.forEach((day,index)=>{
 const option=make('option',day);
 option.value=index;blockForm.elements.day.append(option);
});
for(const [key,label] of Object.entries(categories)){
 const option=make('option',label),badge=make('span',label);
 option.value=key;
 blockForm.elements.category.append(option);
 badge.dataset.category=key;
 schedule.querySelector('.schedule-legend').append(badge);
}
function allTasks(){
 const student=window.studyStudent?.id;
 const shared=Object.values(state.sharedTaskCache||{}).flatMap(list=>
  (list.tasks||[]).filter(task=>task.assignee===student).map(task=>({...task,id:list.id+':'+task.id})));
 return [...state.tasks,...shared].map(task=>localDeadline(task,zone));
}
function windows(from,through){return availability(state.scheduleBlocks,state.scheduleEvents,from,through)}
function planInputs(){return JSON.stringify([state.scheduleBlocks,state.scheduleEvents,allTasks().map(({id,title,subject,due,dueTime,estimateMinutes,done,studySession})=>[id,title,subject,due,dueTime,estimateMinutes,done,studySession])])}
function currentPlan(){
 const settings=state.liveStudyPlan;
 if(!settings)return {sessions:[],remaining:[]};
 const date=localDate(new Date());
 const from=settings.rolling?date:(settings.from<date?date:settings.from);
 const through=settings.rolling?dateAfter(from,6):settings.through;
 if(from>through)return {sessions:[],remaining:[]};
 const base=buildPlan(allTasks(),windows(from,through));
 if(settings.signature===planInputs()&&Array.isArray(settings.draft)){
  const moment=new Date(),time=clock(moment.getHours()*60+moment.getMinutes());
  return {sessions:settings.draft.filter(slot=>slot.date>date||(slot.date===date&&slot.end>time)),remaining:[]};
 }
 return base;
}
function gridMap(){
 const map=new Map();
 for(const block of state.scheduleBlocks)for(const range of blockParts(block)){
  for(let time=range.start;time<range.end;time+=STEP)map.set(range.day+':'+time,{block,first:range.start===time});
 }
 return map;
}
function drawWeek(){
 const previousTop=grid.parentElement.scrollTop;
 grid.replaceChildren();
 const header=make('div');header.setAttribute('role','row');header.className='schedule-grid-head';
 for(const label of ['Time',...days]){
  const cell=make('span',label);
  cell.setAttribute('role','columnheader');header.append(cell);
 }
 grid.append(header);
 const slots=gridMap();
 for(let start=0;start<DAY;start+=STEP){
  const row=make('div');row.className='schedule-grid-row';row.setAttribute('role','row');
  if(start%60===0)row.classList.add('hour');
  const label=make('span',start%60===0?clock(start):'');label.className='schedule-time';
  label.setAttribute('role','rowheader');row.append(label);
  days.forEach((day,index)=>{
   const value=slots.get(index+':'+start),cell=make('div');cell.setAttribute('role','gridcell');
   const slot=button(value?.first?(value.block.title||categories[value.block.type]):'',event=>{
    if(skipDragClick&&event?.detail)return;
    selectedCell={day:index,start};
    openBlock(value?.block);
   });
   slot.dataset.day=index;slot.dataset.start=start;
   slot.tabIndex=index===selectedCell.day&&start===selectedCell.start?0:-1;
   slot.setAttribute('aria-label',day+' '+clock(start)+' · '+(value?(value.block.title||categories[value.block.type]):'Unassigned'));
   if(value){
    slot.dataset.category=value.block.type;
    slot.title=(value.block.title||categories[value.block.type])+(value.block.details?' · '+value.block.details:'');
   }
   cell.append(slot);row.append(cell);
  });
  grid.append(row);
 }
 grid.parentElement.scrollTop=previousTop;
}
let drag=null,skipDragClick=false;
const slotAt=(day,start)=>grid.querySelector(`button[data-day="${day}"][data-start="${start}"]`);
function clearDragPreview(){
 for(const slot of grid.querySelectorAll('[data-drag-selected]'))delete slot.dataset.dragSelected;
}
function selectedRange(origin,end){
 const direction=Math.sign(end-origin.start);
 let last=origin.start;
 while(last!==end){
  const next=last+direction*STEP;
  if(slotAt(origin.day,next)?.dataset.category)break;
  last=next;
 }
 return {day:origin.day,start:Math.min(origin.start,last),end:Math.max(origin.start,last)+STEP};
}
grid.onpointerdown=event=>{
 skipDragClick=false;
 const slot=event.target.closest('button[data-day][data-start]');
 if(drag||event.button!==0||event.pointerType==='touch'||!slot||slot.dataset.category)return;
 drag={id:event.pointerId,slot,day:Number(slot.dataset.day),start:Number(slot.dataset.start),range:null};
 slot.setPointerCapture?.(event.pointerId);
};
grid.onpointermove=event=>{
 if(event.pointerId!==drag?.id)return;
 const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('#schedule-grid button[data-day][data-start]');
 if(!target)return;
 const end=Number(target.dataset.start);
 if(end===drag.start&&!drag.range)return;
 const range=selectedRange(drag,end);
 if(range.start===drag.range?.start&&range.end===drag.range?.end)return;
 drag.range=range;
 clearDragPreview();
 for(let start=range.start;start<range.end;start+=STEP)slotAt(range.day,start).dataset.dragSelected='';
};
function finishDrag(event,canceled=false){
 if(event.pointerId!==drag?.id)return;
 const {range}=drag;
 drag=null;
 clearDragPreview();
 if(canceled||!range)return;
 skipDragClick=true;
 selectedCell={day:range.day,start:range.start};
 openBlock(null,range);
}
grid.onpointerup=event=>finishDrag(event);
grid.onpointercancel=event=>finishDrag(event,true);
grid.onlostpointercapture=event=>finishDrag(event,true);
grid.onkeydown=event=>{
 const slot=event.target.closest('button[data-day]');
 if(!slot||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
 event.preventDefault();
 const day=Number(slot.dataset.day),start=Number(slot.dataset.start);
 selectedCell={day:Math.max(0,Math.min(6,day+(event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0))),
  start:Math.max(0,Math.min(DAY-STEP,start+(event.key==='ArrowDown'?STEP:event.key==='ArrowUp'?-STEP:0)))};
 slot.tabIndex=-1;
 const next=grid.querySelector(`button[data-day="${selectedCell.day}"][data-start="${selectedCell.start}"]`);
 next.tabIndex=0;next.focus();
};
function openBlock(block,range){
 editingBlock=block?.id||null;
 blockForm.reset();
 blockForm.elements.day.value=block?.day??selectedCell.day;
 blockForm.elements.start.value=clock(block?.start??selectedCell.start);
 blockForm.elements.end.value=clock((block?.end??range?.end??(selectedCell.start+STEP))%DAY);
 blockForm.elements.category.value=block?.type||'class';
 blockForm.elements.title.value=block?.title||'';
 blockForm.elements.details.value=block?.details||'';
 el('schedule-remove-block').hidden=!editingBlock;
 el('schedule-block-status').textContent='';
 blockDialog.showModal();
}
el('schedule-add-block').onclick=()=>openBlock();
el('schedule-dismiss-block').onclick=()=>blockDialog.close();
el('schedule-remove-block').onclick=()=>{
 state.scheduleBlocks=state.scheduleBlocks.filter(block=>block.id!==editingBlock);
 blockDialog.close();drawWeek();save();
};
blockForm.onsubmit=event=>{
 event.preventDefault();
 const fields=blockForm.elements;
 const start=parseTime(fields.start.value),end=parseTime(fields.end.value);
 const item={id:editingBlock||crypto.randomUUID(),day:Number(fields.day.value),start,end,type:fields.category.value,
  title:fields.title.value.trim(),details:fields.details.value.trim()};
 const status=el('schedule-block-status');
 if(!Number.isFinite(start)||!Number.isFinite(end)||start===end||start%STEP||end%STEP){
  status.textContent='Choose different start and end times in 15-minute increments.';return;
 }
 if(conflicts(item,state.scheduleBlocks)){
  status.textContent='This overlaps another block. Adjust or remove that block first.';return;
 }
 if(!editingBlock&&state.scheduleBlocks.length>=600){status.textContent='Remove a block before adding another.';return}
 state.scheduleBlocks=[...state.scheduleBlocks.filter(block=>block.id!==item.id),item];
 selectedCell={day:item.day,start:item.start};
 blockDialog.close();drawWeek();save();
};
function openEvent(event){
 editingEvent=event?.id||null;
 eventForm.reset();
 const fields=eventForm.elements;
 fields.title.value=event?.title||'';
 fields.date.value=event?.date||selectedDate;
 fields.category.value=event?.type||'Event';
 fields.allDay.checked=event?event.start==='':false;
 fields.start.value=event?.start||'09:00';
 fields.end.value=event?.end||'10:00';
 fields.details.value=event?.details||'';
 fields.allDay.onchange();
 el('schedule-remove-event').hidden=!editingEvent;
 el('schedule-event-status').textContent='';
 eventDialog.showModal();
}
eventForm.elements.allDay.onchange=()=>{
 eventForm.elements.start.disabled=eventForm.elements.end.disabled=eventForm.elements.allDay.checked;
};
el('planner-event-add').onclick=()=>openEvent();
el('schedule-dismiss-event').onclick=()=>eventDialog.close();
el('schedule-remove-event').onclick=()=>{
 state.scheduleEvents=state.scheduleEvents.filter(event=>event.id!==editingEvent);
 eventDialog.close();save();
};
eventForm.onsubmit=event=>{
 event.preventDefault();
 const f=eventForm.elements,start=f.allDay.checked?'':f.start.value,end=f.allDay.checked?'':f.end.value;
 const item={id:editingEvent||crypto.randomUUID(),title:f.title.value.trim(),date:f.date.value,type:f.category.value,
  start,end,details:f.details.value.trim()};
 if(!item.title||!dateField(item.date)||(start!==''&&end<=start)){
  el('schedule-event-status').textContent='Enter a name, a date, and an end time after the start time.';return;
 }
 if(!editingEvent&&state.scheduleEvents.length>=300){el('schedule-event-status').textContent='Remove an event before adding another.';return}
 state.scheduleEvents=[...state.scheduleEvents.filter(event=>event.id!==item.id),item];
 selectedDate=item.date;month=item.date.slice(0,7)+'-01';
 eventDialog.close();save();
};
function shiftMonth(delta){
 const value=new Date(month+'T12:00:00Z');
 value.setUTCMonth(value.getUTCMonth()+delta);
 return value.toISOString().slice(0,10);
}
function changeMonth(delta){
 month=shiftMonth(delta);
 selectedDate=month;
 drawCalendar();
}
el('calendar-prev').onclick=()=>changeMonth(-1);
el('calendar-next').onclick=()=>changeMonth(1);
el('calendar-today').onclick=()=>{selectedDate=localDate(new Date());month=selectedDate.slice(0,7)+'-01';drawCalendar()};
function drawCalendar(){
 const box=el('calendar-grid'),detail=el('calendar-day'),plan=currentPlan(),tasks=allTasks();
 box.replaceChildren();
 el('calendar-month').textContent=showDate(month,{month:'long',year:'numeric'});
 days.forEach(day=>{
  const heading=make('span',day.slice(0,3));
  heading.title=day;
  box.append(heading);
 });
 const itemsByDate=new Map();
 function addItem(date,title,kind){
  if(!date)return;
  if(!itemsByDate.has(date))itemsByDate.set(date,[]);
  itemsByDate.get(date).push({title,kind});
 }
 for(const event of state.scheduleEvents)addItem(event.date,event.title,'event');
 for(const task of tasks)if(!task.done)addItem(task.due,task.title,'task');
 for(const session of plan.sessions)addItem(session.date,session.title,'study');
 const firstWeekday=weekday(month),start=dateAfter(month,-firstWeekday);
 const nextMonth=shiftMonth(1);
 const daysInMonth=Number(dateAfter(nextMonth,-1).slice(-2));
 const cellCount=Math.ceil((firstWeekday+daysInMonth)/7)*7;
 const today=localDate(new Date());
 for(let offset=0;offset<cellCount;offset++){
  const date=dateAfter(start,offset),items=itemsByDate.get(date)||[];
  const day=button('',()=>{selectedDate=date;month=date.slice(0,7)+'-01';drawCalendar();box.querySelector('[aria-pressed=true]')?.focus()});
  day.setAttribute('aria-label',showDate(date,{weekday:'long',month:'long',day:'numeric',year:'numeric'})+(items.length?' · '+items.length+(items.length===1?' item':' items'):''));
  day.setAttribute('aria-pressed',String(date===selectedDate));
  if(date===today)day.setAttribute('aria-current','date');
  if(date.slice(0,7)!==month.slice(0,7))day.className='other-month';
  const number=make('span',String(Number(date.slice(-2))));
  number.className='calendar-day-number';
  day.append(number);
  if(items.length){
   const preview=make('span');
   preview.className='calendar-cell-items';
   for(const item of items.slice(0,2)){
    const title=make('span',item.title);
    title.className='calendar-item calendar-item-'+item.kind;
    preview.append(title);
   }
   if(items.length>2)preview.append(make('small','+'+(items.length-2)+' more'));
   const count=make('span',String(items.length));
   count.className='calendar-cell-count';
   day.append(preview,count);
  }
  box.append(day);
 }
 detail.replaceChildren(make('h4',showDate(selectedDate,{weekday:'long',month:'long',day:'numeric'})));
 const rows=[];
 for(const event of state.scheduleEvents.filter(item=>item.date===selectedDate)){
  rows.push({time:event.start,label:(event.start?event.start+'–'+event.end:'All day')+' · '+event.type+' · '+event.title,
   details:event.details,edit:()=>openEvent(event)});
 }
 for(const task of tasks.filter(item=>item.due===selectedDate)){
  rows.push({time:task.dueTime||'23:59',label:(task.done?'Done · ':'Due · ')+task.title+(task.dueTime?' · '+task.dueTime:'')});
 }
 for(const slot of plan.sessions.filter(item=>item.date===selectedDate)){
  rows.push({time:slot.start,label:slot.start+'–'+slot.end+' · Study · '+slot.title,details:slot.details});
 }
 rows.sort((a,b)=>a.time.localeCompare(b.time));
 if(!rows.length)detail.append(make('p','No events, deadlines, or study sessions.'));
 else{
  const list=make('ul');
  for(const row of rows){
   const item=make('li');
   item.append(make('span',row.label));
   if(row.edit)item.append(button('Edit',row.edit));
   if(row.details)item.append(make('p',row.details));
   list.append(item);
  }
  detail.append(list);
 }
}
function drawPlan(){
 const box=el('schedule-live-items'),toggle=el('schedule-live-toggle');
 toggle.textContent=state.liveStudyPlan?'Turn off live planning':'Keep my study plan updated';
 toggle.setAttribute('aria-pressed',String(!!state.liveStudyPlan));
 box.replaceChildren();
 if(!state.liveStudyPlan)return;
 const plan=currentPlan();
 if(!plan.sessions.length)box.append(make('p','No study time scheduled. Mark available blocks and add unfinished tasks.'));
 else{
  const list=make('ul');
  for(const slot of plan.sessions){
   list.append(make('li',showDate(slot.date,{weekday:'short',month:'short',day:'numeric'})+
    ' · '+slot.start+'–'+slot.end+' · '+slot.title));
  }
  box.append(list);
 }
 if(plan.remaining.length){
  const details=make('details'),list=make('ul');
  details.append(make('summary','Tasks that need more study time'));
  for(const item of plan.remaining)list.append(make('li',item.title+' · '+item.minutes+' min unscheduled'));
  details.append(list);box.append(details);
 }
}
function refresh(){
 const signature=planInputs()+JSON.stringify(state.liveStudyPlan||null);
 if(signature===lastCalendarState)return;
 lastCalendarState=signature;drawPlan();drawCalendar();
}
el('schedule-live-toggle').onclick=()=>{
 state.liveStudyPlan=state.liveStudyPlan?null:{rolling:true};
 save();
};
function saveDraft(from,through,sessions){
 const allowed=windows(from,through);
 if(sessions.some(slot=>!allowed.some(window=>window.date===slot.date&&window.start<=slot.start&&window.end>=slot.end))){
  throw Error('Your availability changed. Draft a new plan before saving.');
 }
 state.liveStudyPlan={from,through,draft:sessions,signature:planInputs()};
 save();
}
window.studySchedule={refresh,windows,saveDraft,tasks:allTasks,
 weekly:()=>state.scheduleBlocks.filter(block=>block.type!=='free').map(block=>({
  day:days[block.day],start:clock(block.start),end:clock(block.end),
  category:categories[block.type],title:block.title||'',details:block.details||''
 })),
 events:(from,through)=>state.scheduleEvents.filter(event=>event.date>=from&&event.date<=through),
 hasAvailability:()=>state.scheduleBlocks.some(block=>block.type==='free')};
drawWeek();refresh();
document.addEventListener('study-tab-change',event=>{
 if(event.detail.tab==='my-schedule'&&!gridInitialized){
  gridInitialized=true;
  requestAnimationFrame(()=>{grid.parentElement.scrollTop=8*4*22});
 }
 if(event.detail.tab==='planner'||event.detail.tab==='my-schedule'){drawPlan();drawCalendar()}
});
})();

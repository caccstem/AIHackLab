const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const window={};
vm.runInNewContext(fs.readFileSync('public/study-assets/schedule-core.js','utf8'),{window,Date,Intl});
const {conflicts,availability,buildPlan,localDeadline}=window.StudyScheduleCore;

test('overnight blocks prevent conflicting availability on the next day',()=>{
 const sleep={id:'sleep',day:6,start:1320,end:420,type:'sleep'};
 assert(conflicts({id:'free',day:0,start:360,end:480},[sleep]));
 assert(!conflicts({id:'free',day:0,start:420,end:480},[sleep]));
 assert(!conflicts({id:'sleep',day:6,start:1320,end:420},[sleep]));
});

test('available intervals exclude past minutes and calendar events',()=>{
 const monday='2026-12-07',now=new Date(2026,11,7,9,10);
 const free=[{id:'free',day:0,start:540,end:720,type:'free'}];
 const events=[{date:monday,type:'Exam',start:'10:07',end:'10:28'}];
 const slots=availability(free,events,monday,monday,now);
 assert.equal(JSON.stringify(slots),JSON.stringify([
  {date:monday,start:'09:15',end:'10:00'},
  {date:monday,start:'10:30',end:'12:00'}
 ]));
 assert.equal(availability(free,[{date:monday,type:'Event',start:'',end:''}],monday,monday,now).length,0);
});

test('live planning respects due times, estimates and changes in completion',()=>{
 const windows=[{date:'2026-12-07',start:'09:00',end:'12:00'}];
 const testTask={id:'a',title:'Study for test',estimateMinutes:75,due:'2026-12-07',dueTime:'10:15',done:false};
 const paper={id:'b',title:'Write essay',estimateMinutes:45,due:'2026-12-08',done:false};
 let plan=buildPlan([paper,testTask],windows);
 assert.equal(plan.sessions[0].title,testTask.title);
 assert.equal(plan.sessions[1].end,'10:15');
 assert.equal(plan.sessions[2].start,'10:15');
 testTask.done=true;
 plan=buildPlan([paper,testTask],windows);
 assert.equal(plan.sessions.length,1);
 assert.equal(plan.sessions[0].start,'09:00');
 testTask.done=false;
 testTask.dueTime='09:30';
 plan=buildPlan([paper,testTask],windows);
 assert.equal(plan.sessions[0].end,'09:30');
 assert.equal(plan.remaining[0].minutes,45);
 testTask.estimateMinutes=15;
 assert.equal(buildPlan([paper,testTask],windows).sessions[0].end,'09:15');
});

test('an eastern deadline converts to the calendar’s local time',()=>{
 const value=localDeadline({due:'2026-12-07',dueTime:'01:00',dueZone:'America/New_York'},'America/Los_Angeles');
 assert.equal(value.due,'2026-12-06');
 assert.equal(value.dueTime,'22:00');
});

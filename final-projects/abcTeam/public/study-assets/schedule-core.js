'use strict';
(()=>{
const STEP=15,DAY=1440;
const categories={class:'Class',travel:'Travel',sleep:'Sleep',free:'Available'};
function localDate(date){
 return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
}
function dateAfter(date,days){
 const utc=new Date(date+'T12:00:00Z');
 utc.setUTCDate(utc.getUTCDate()+days);
 return utc.toISOString().slice(0,10);
}
function weekday(date){return (new Date(date+'T12:00:00Z').getUTCDay()+6)%7}
function parseTime(value){
 if(typeof value!=='string'||!/^\d{2}:\d{2}$/.test(value))return NaN;
 const [hour,minute]=value.split(':').map(Number);
 if(hour>24||minute>59||(hour===24&&minute))return NaN;
 return hour*60+minute;
}
function clock(minute){
 return String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
}
function blockParts(block){
 return block.end>block.start?[{day:block.day,start:block.start,end:block.end}]:[
  {day:block.day,start:block.start,end:DAY},
  {day:(block.day+1)%7,start:0,end:block.end}
 ];
}
function overlap(a,b){return a.start<b.end&&b.start<a.end}
function conflicts(block,others){
 return blockParts(block).some(part=>others.some(other=>other.id!==block.id&&
  blockParts(other).some(segment=>segment.day===part.day&&overlap(part,segment))));
}
function availability(blocks,events,from,through,now=new Date()){
 const today=localDate(now),current=now.getHours()*60+now.getMinutes();
 const windows=[];
 for(let date=from,dateCount=0;date<=through&&dateCount<31;date=dateAfter(date,1),dateCount++){
  if(date<today)continue;
  const busy=events.filter(event=>event.date===date&&event.type!=='Deadline').map(event=>({
   start:event.start===''?0:parseTime(event.start),end:event.end===''?DAY:parseTime(event.end)
  }));
  const day=weekday(date);
  for(const block of blocks){
   if(block.type!=='free')continue;
   for(const part of blockParts(block)){
    if(part.day!==day)continue;
    let open=null;
    for(let start=part.start;start<part.end;start+=STEP){
     const end=start+STEP;
     const usable=!(date===today&&start<current)&&!busy.some(event=>overlap({start,end},event));
     if(usable&&open===null)open=start;
     if(open!==null&&(!usable||end===part.end)){
      windows.push({date,start:clock(open),end:clock(usable?end:start)});
      open=null;
     }
    }
   }
  }
 }
 return windows.sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
}
function localDeadline(task,zone){
 if(!task.due||!task.dueTime||!task.dueZone||task.dueZone===zone)return task;
 try{
  const formatter=timeZone=>new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const inZone=(format,time)=>{
   const parts=Object.fromEntries(format.formatToParts(new Date(time)).map(part=>[part.type,part.value]));
   return {date:parts.year+'-'+parts.month+'-'+parts.day,time:parts.hour+':'+parts.minute};
  };
  const target=Date.parse(task.due+'T'+task.dueTime+':00Z'),source=formatter(task.dueZone);
  let instant=target;
  for(let attempt=0;attempt<2;attempt++){
   const wall=inZone(source,instant);
   instant+=target-Date.parse(wall.date+'T'+wall.time+':00Z');
  }
  const local=inZone(formatter(zone),instant);
  return {...task,due:local.date,dueTime:local.time,dueZone:zone};
 }catch{return task}
}
function priority(task){return (task.due||'9999-99-99')+(task.dueTime||'24:00')}
function buildPlan(tasks,windows){
 const slots=windows.map(window=>({...window,start:parseTime(window.start),end:parseTime(window.end)}));
 const items=tasks.filter(task=>!task.done&&!task.studySession).sort((a,b)=>priority(a).localeCompare(priority(b))||String(a.id).localeCompare(String(b.id)));
 const sessions=[],remaining=[];
 for(const task of items){
  let needed=Math.ceil((Number.isSafeInteger(task.estimateMinutes)&&task.estimateMinutes>0?task.estimateMinutes:30)/STEP)*STEP;
  for(const slot of slots){
   if(!needed||task.due&&slot.date>task.due)break;
   const limit=task.due===slot.date?Math.min(slot.end,parseTime(task.dueTime||'24:00')):slot.end;
   const capacity=Math.floor((limit-slot.start)/STEP)*STEP;
   if(capacity<STEP)continue;
   let available=Math.min(capacity,needed);
   while(available){
    const minutes=Math.min(60,available);
    sessions.push({taskId:String(task.id),title:task.title,date:slot.date,start:clock(slot.start),
     end:clock(slot.start+minutes),details:task.subject||''});
    slot.start+=minutes;
    needed-=minutes;
    available-=minutes;
   }
  }
  if(needed)remaining.push({title:task.title,minutes:needed});
 }
 sessions.sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
 return {sessions,remaining};
}
window.StudyScheduleCore={STEP,DAY,categories,localDate,dateAfter,weekday,parseTime,clock,blockParts,conflicts,availability,localDeadline,buildPlan};
})();

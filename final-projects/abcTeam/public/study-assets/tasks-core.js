'use strict';
(()=>{
function merge(tasks,todos){const result=Array.isArray(tasks)?tasks.slice():[],ids=new Set(result.map(task=>String(task.id)));let migrated=false;for(const todo of Array.isArray(todos)?todos:[]){if(!todo||typeof todo.id!=='string'||typeof todo.text!=='string')continue;const id='todo:'+todo.id;if(ids.has(id))continue;result.push({id,title:todo.text,subject:'',due:'',done:!!todo.done});ids.add(id);migrated=true}return{tasks:result,migrated}}
function compare(a,b){return Number(a.done)-Number(b.done)||(a.due||'9999-99-99').localeCompare(b.due||'9999-99-99')}
/** @param {string} due @param {string} repeat @param {number} anchor */
function nextDue(due,repeat,anchor){
 if(!due||!['daily','weekdays','weekly','monthly'].includes(repeat))return '';
 const date=new Date(due+'T12:00:00Z');
 if(!Number.isFinite(date.getTime()))return '';
 if(repeat==='monthly'){
  // Keep the original day when a shorter month temporarily moves the deadline.
  const day=anchor||date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth()+1,1);
  const last=new Date(date);
  last.setUTCMonth(last.getUTCMonth()+1,0);
  date.setUTCDate(Math.min(day,last.getUTCDate()));
 }else{
  date.setUTCDate(date.getUTCDate()+(repeat==='weekly'?7:1));
  if(repeat==='weekdays')while(date.getUTCDay()===0||date.getUTCDay()===6)date.setUTCDate(date.getUTCDate()+1);
 }
 const next=date.toISOString().slice(0,10);
 return /^\d{4}-\d{2}-\d{2}$/.test(next)?next:'';
}
if(typeof window!=='undefined')window.StudyTasks={merge,compare,nextDue};
})();

import {friendDb,isBlocked} from './friend-store';
export type ListRow={id:string,owner_id:string,name:string,data:string,revision:number};
export type SharedTask={id:string,title:string,subject:string,due:string,dueTime:string,dueZone:string,assignee:string,description:string,done:boolean,estimateMinutes?:number,repeat?:string,repeatDay?:number,nextOccurrenceCreated?:boolean};
export function taskValue(value:any,allowed:Set<string>):SharedTask|null{if(!value||typeof value!=='object')return null;const id=String(value.id||''),title=typeof value.title==='string'?value.title.trim():'';if(!id||id.length>100||!title||title.length>200||typeof value.done!=='boolean')return null;const subject=typeof value.subject==='string'?value.subject:'',description=typeof value.description==='string'?value.description:'',due=typeof value.due==='string'?value.due:'',dueTime=typeof value.dueTime==='string'?value.dueTime:'',dueZone=typeof value.dueZone==='string'?value.dueZone:'UTC',assignee=typeof value.assignee==='string'?value.assignee.trim():'';const estimateMinutes=value.estimateMinutes??0;if(!Number.isSafeInteger(estimateMinutes)||estimateMinutes<0||estimateMinutes>1440)return null;if(subject.length>40||description.length>4000||due&&(!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(Date.parse(due+'T12:00:00Z'))||new Date(due+'T12:00:00Z').toISOString().slice(0,10)!==due)||dueTime&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(dueTime)||dueTime&&!due||assignee&&!allowed.has(assignee))return null;const repeat=value.repeat??'',repeatDay=value.repeatDay??0;
if(!['','daily','weekdays','weekly','monthly'].includes(repeat)||repeat&&!due||!Number.isInteger(repeatDay)||repeatDay<0||repeatDay>31)return null;
try{new Intl.DateTimeFormat('en',{timeZone:dueZone})}catch{return null}return{id,title,subject,description,due,dueTime,dueZone,assignee,done:value.done,estimateMinutes,...(repeat?{repeat,repeatDay}:{}),...(value.nextOccurrenceCreated===true?{nextOccurrenceCreated:true}:{})}}
export async function listAccess(id:string,userId:string){const db=friendDb(),row=await db.prepare('SELECT * FROM study_task_lists WHERE id=?').bind(id).first<ListRow>();if(!row||row.owner_id!==userId&&await isBlocked(userId,row.owner_id))return null;if(row.owner_id!==userId&&!await db.prepare("SELECT id FROM study_task_list_members WHERE list_id=? AND user_id=? AND status='active'").bind(id,userId).first())return null;return row}
export async function listDetail(row:ListRow,userId:string){const db=friendDb(),owner=await db.prepare('SELECT id,username,name FROM study_accounts WHERE id=?').bind(row.owner_id).first();const members=await db.prepare('SELECT a.id,a.username,a.name,m.status FROM study_task_list_members m JOIN study_accounts a ON a.id=m.user_id WHERE m.list_id=? ORDER BY a.username').bind(row.id).all();return{id:row.id,name:row.name,revision:row.revision,tasks:JSON.parse(row.data),owner,canManage:row.owner_id===userId,members:members.results.filter((m:any)=>row.owner_id===userId||m.status==='active')}}

// Keep recurrence dates consistent with the offline planner in tasks-core.js.
export function nextDue(due:string,repeat:string,anchor:number){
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

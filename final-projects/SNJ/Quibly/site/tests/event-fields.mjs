import assert from 'node:assert/strict';
import '../public/answer-engine.js';
const {askLocal}=globalThis.QuiblyEngine;
const notes=`TIME比赛时间Saturday, December 12, 2026
9 AM–1 PM Pacific2026年12月12日（星期六）
太平洋时间上午9点至下午1点
LOCATION比赛地点US Badminton Academy美国羽毛球学院4569 Las Positas Rd, Unit A
Livermore, CA 94551加州利弗莫尔市 Las Positas 路4569号 A室，邮编94551
Tournament events赛事项目
Tournament schedule比赛日程
9 AM–1 PM Pacific太平洋时间上午9点至下午1点
Saturday, December 12, 20262026年12月12日（星期六）
US Badminton Academy美国羽毛球学院`;
for(const question of ['where is the event located','where was the event located','Where is this event?']){
 assert.equal(await askLocal({},notes,question),'US Badminton Academy, 4569 Las Positas Rd, Unit A, Livermore, CA 94551');
}
for(const question of ['hi what date was the event','when is the tournament','When was this event hosted?']){
 assert.equal(await askLocal({},notes,question),'Saturday, December 12, 2026, 9 AM–1 PM Pacific');
}
assert.equal(await askLocal({},'Venue: Green Hall','Where is the event?'),'Green Hall');
assert.equal(await askLocal({},'Date: May 12, 2027','What date is the event?'),'May 12, 2027');
let requests=0;
globalThis.fetch=async()=>{requests++;return Response.json({message:{content:'{"quote":""}'}})};
const host={controller:new AbortController(),endpoint:'http://localhost/'};
assert.equal(await askLocal(host,notes,'Where is parking?'),'');
assert.equal(await askLocal(host,notes,'When is the registration deadline?'),'');
assert.equal(await askLocal(host,'Venue: East Hall\nVenue: West Hall','Where is the event?'),'');
assert(requests>=3);
console.log('Event field tests passed');

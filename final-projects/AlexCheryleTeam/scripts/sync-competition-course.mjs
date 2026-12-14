import {readFileSync,writeFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const start=source.indexOf('const levels=')+'const levels='.length,end=source.indexOf('].map((x,i)=>',start)+1;
if(start<13||end<=start)throw Error('Cannot read the learning course for competitions.');
const course=vm.runInNewContext('('+source.slice(start,end)+')',Object.create(null),{timeout:1000});
const levels=course.map(([title,description,topic,items])=>({title,topic,words:items.split(';').map(item=>{const [zh,py,en]=item.split('|');return {zh,py,en}})}));
writeFileSync(new URL('../lib/competition-course.mjs',import.meta.url),'// Generated from the authored learning course by scripts/sync-competition-course.mjs.\nexport default '+JSON.stringify(levels)+';\n');

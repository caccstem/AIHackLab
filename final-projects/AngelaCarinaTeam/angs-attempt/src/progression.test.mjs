import test from 'node:test';
import assert from 'node:assert/strict';
import {emptySaved, resolve, reviewEligible, reviewSession, parseSaved} from './progression.ts';

test('Review samples 10 different encountered, unmastered recipes without a spacing gate',()=>{
 const ids=Array.from({length:15},(_,i)=>'recipe_'+i);
 let saved=emptySaved();
 for(const id of ids.slice(0,9)) saved=resolve(saved,id,'learn',true);
 assert.deepEqual(reviewSession(saved,ids),[]);
 saved=resolve(saved,ids[9],'game',false);
 assert.equal(reviewEligible(saved,ids).length,10);
 const selection=reviewSession(saved,[...ids,ids[9]],()=>.9);
 assert.equal(selection.length,10);
 assert.equal(new Set(selection).size,10);
 assert.equal(selection[0],ids[9]);
 assert.deepEqual(new Set(selection),new Set(ids.slice(0,10)));
 for(let i=0;i<3;i++) saved=resolve(saved,ids[0],'review',true);
 assert.deepEqual(reviewSession(saved,ids),[]);
});

test('missed recipes carry stronger weight while correct-only recipes can still be chosen',()=>{
 const ids=Array.from({length:20},(_,i)=>'recipe_'+i);
 let saved=emptySaved();
 for(const [i,id] of ids.entries()) saved=resolve(saved,id,'game',i>=10);
 let missedFirst=0,correctFirst=0;
 for(let i=0;i<130;i++){
  const [first]=reviewSession(saved,ids,()=>(i+.5)/130);
  if(saved.progress[first].totalMistakes) missedFirst++;
  else correctFirst++;
 }
 assert.deepEqual([missedFirst,correctFirst],[120,10]);
 const reviewMiss=resolve(saved,ids[10],'review',false);
 assert.equal(reviewMiss.progress[ids[10]].missedInLearnGame,false);
 assert.equal(reviewMiss.progress[ids[10]].totalMistakes,1);
 assert.equal(reviewSession(reviewMiss,ids,()=>.85)[0],ids[10]);
 const correctOnly=ids.reduce((s,id)=>resolve(s,id,'learn',true),emptySaved());
 assert.equal(reviewSession(correctOnly,ids).length,10);
 const manyCorrect=Array.from({length:300},(_,i)=>'extra_'+i)
  .reduce((s,id)=>resolve(s,id,'learn',true),saved);
 assert.ok(manyCorrect.progress[reviewSession(manyCorrect,Object.keys(manyCorrect.progress),()=>.8)[0]].missedInLearnGame);
});

test('later mistakes raise the requirement and preserve successes in all modes',()=>{
 let saved=resolve(emptySaved(),'axe','learn',false);
 assert.equal(saved.progress.axe.requiredReviews,3);
 assert.equal(saved.progress.axe.successfulReviews,0);
 saved=resolve(saved,'axe','learn',false);
 assert.equal(saved.progress.axe.requiredReviews,5);
 saved=resolve(resolve(saved,'axe','review',true),'axe','review',true);
 assert.equal(saved.progress.axe.successfulReviews,2);
 saved=resolve(saved,'axe','game',false);
 assert.equal(saved.progress.axe.requiredReviews,7);
 assert.equal(saved.progress.axe.successfulReviews,2);
 saved=resolve(saved,'axe','review',false);
 assert.equal(saved.progress.axe.requiredReviews,9);
 assert.equal(saved.progress.axe.totalMistakes,4);
});

test('mastery counts accumulated correct reviews and reactivates at three after a new mistake',()=>{
 let saved=resolve(emptySaved(),'axe','learn',true);
 for(let i=1;i<=3;i++){
  saved=resolve(saved,'axe','review',true);
  saved=resolve(saved,'axe','game',true);
  assert.equal(saved.progress.axe.successfulReviews,i);
  assert.equal(saved.progress.axe.mastered,i===3);
 }
 assert.deepEqual(reviewEligible(saved,['axe']),[]);
 saved=resolve(saved,'axe','game',false);
 assert.equal(saved.progress.axe.requiredReviews,3);
 assert.equal(saved.progress.axe.successfulReviews,0);
 assert.equal(saved.progress.axe.mastered,false);
 assert.deepEqual(reviewEligible(saved,['axe']),['axe']);
 saved=resolve(saved,'axe','learn',false);
 assert.equal(saved.progress.axe.requiredReviews,5);
});

test('migration keeps explicit history and mastery without inventing earned reviews',()=>{
 const old={version:3,language:'no',difficulty:'hard',completedQuestions:25,reviewUnlocked:true,testResults:[],
  progress:{ axe:{attempts:8,totalMistakes:2,cycleMistakes:2,completedReviews:'3',sourceMode:'practice',lastMistakeAt:'2026-11-07T12:00:00.000Z'},
   bowl:{attempts:5,totalMistakes:1,mastered:true,completedReviews:'2'} }};
 const saved=parseSaved(JSON.stringify(old));
 assert.equal(saved.progress.axe.sourceMode,'learn');
 assert.equal(saved.progress.axe.totalMistakes,2);
 assert.equal(saved.progress.axe.requiredReviews,7);
 assert.equal(saved.progress.axe.successfulReviews,0);
 assert.equal(saved.progress.bowl.mastered,true);
 assert.equal(saved.progress.bowl.successfulReviews,0);
 assert.equal(saved.language,'no');
 assert.equal(saved.difficulty,'hard');
 assert.equal(saved.completedQuestions,25);
 assert.equal('testResults' in saved,false);
 assert.equal('reviewUnlocked' in saved,false);
 assert.deepEqual(parseSaved(JSON.stringify(saved)),saved);
 assert.deepEqual(parseSaved('broken'),emptySaved());
});


test('migration preserves ambiguous history without using Review-only records as Learn or Game encounters',()=>{
 const legacy={version:4,progress:{
  axe:{attempts:2,totalMistakes:1,sourceMode:'review',requiredReviews:5,streak:1},
  stick:{attempts:2,totalMistakes:1,sourceMode:'learn',requiredReviews:5,streak:1}
 }};
 const saved=parseSaved(JSON.stringify(legacy));
 assert.equal(saved.progress.axe.totalMistakes,1);
 assert.equal(saved.progress.axe.successfulReviews,1);
 assert.deepEqual(reviewEligible(saved,['axe','stick']),['stick']);
 assert.deepEqual(reviewEligible(resolve(saved,'axe','game',true),['axe','stick']),['axe','stick']);
});

test('the legacy first-miss penalty is removed when the attempt history identifies it',()=>{
 const old={version:5,progress:{stone_pickaxe:{attempts:1,totalMistakes:1,requiredReviews:5,streak:0,encountered:true}}};
 const saved=parseSaved(JSON.stringify(old));
 assert.equal(saved.progress.stone_pickaxe.requiredReviews,3);
 assert.equal(saved.progress.stone_pickaxe.successfulReviews,0);
 const reviewed=resolve(saved,'stone_pickaxe','review',true);
 const missed=resolve(reviewed,'stone_pickaxe','game',false);
 assert.equal(missed.progress.stone_pickaxe.successfulReviews,1);
 assert.equal(missed.progress.stone_pickaxe.requiredReviews,5);
});

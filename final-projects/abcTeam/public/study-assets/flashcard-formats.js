'use strict';
(()=>{
const labels={recall:'Question and answer','multiple-choice':'Multiple choice','fill-in-the-blank':'Fill in the blank'};
const normalize=value=>String(value??'').normalize('NFKC').toLocaleLowerCase()
 .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const hasBlank=question=>/_{2,}/.test(question);
function tidy(card){
 const text=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
 const question=text(card?.question,300),answer=text(card?.answer,800);
 if(!question||!answer)return null;
 const source=Array.isArray(card.choices)?card.choices:[];
 const key=normalize(answer),choices=new Map();
 for(const value of source){
  const option=text(value,800),normalized=normalize(option);
  if(normalized&&!choices.has(normalized))choices.set(normalized,normalized===key?answer:option);
 }
 const distractors=[...choices.values()].filter(value=>normalize(value)!==key).slice(0,3);
 const format=card.format==='fill-in-the-blank'&&hasBlank(question)?card.format:
  card.format==='multiple-choice'&&key&&distractors.length>=2?card.format:'recall';
 const options=format==='multiple-choice'?[...distractors,answer]:[];
 const result={question,answer,format,choices:options};
 for(const [key,max] of [['term',120],['example',300],['reversePrompt',300],['reverseAnswer',800]]){
  const value=text(card[key],max);
  if(value)result[key]=value;
 }
 return result;
}
function side(card,reverse,pool=[]){
 if(!reverse)return card;
 const question=card.reversePrompt||card.answer,answer=card.reverseAnswer||card.question;
 if(card.example&&card.reverseAnswer===card.example){
  const options=new Map();
  for(const other of pool){
   if(!other.example||other.reverseAnswer!==other.example||other.term===card.term)continue;
   const value=normalize(other.example);
   if(value&&value!==normalize(answer)&&!options.has(value))options.set(value,other.example);
   if(options.size===3)break;
  }
  if(options.size>=2)return {question:question.replace(/^Recall /,'Choose '),answer,
   format:'multiple-choice',choices:[...options.values(),answer]};
 }
 return {question,answer,format:'recall',choices:[]};
}
function simpleNumber(value){
 const text=String(value??'').normalize('NFKC').trim().replace(/−/g,'-');
 const fraction=/^([+-]?\d+)\s*\/\s*([+-]?\d+)$/.exec(text);
 if(fraction)return Number(fraction[2])?Number(fraction[1])/Number(fraction[2]):NaN;
 return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)?Number(text):NaN;
}
function answerHint(answer,{blank=false,reverse=false,example=false,term=false}={}){
 if(Number.isFinite(simpleNumber(answer)))return 'Enter only a number. An equivalent decimal or fraction is accepted.';
 const value=String(answer??'').trim();
 const count=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(value)
  ?0:value.split(/\s+/).filter(Boolean).length;
 const words=count>1?' ('+count+' words)':'';
 if(example)return 'Type the full example sentence'+words+', using the saved wording.';
 if(term)return 'Type only the vocabulary term'+words+'.';
 if(blank)return count===1?'Type only the missing word.':'Type only the missing phrase'+words+'.';
 if(reverse)return 'Type the original prompt'+words+', using the saved wording.';
 return count===1?'Type the saved answer as one word.':
  'Type the saved '+(/[.!?]$/.test(value)?'sentence':'answer')+words+'.';
}
function shuffle(choices,rng=Math.random){
 const result=choices.slice();
 for(let i=result.length-1;i>0;i--){
  const j=Math.floor(rng()*(i+1));
  [result[i],result[j]]=[result[j],result[i]];
 }
 return result;
}
function matches(answer,value){
 const number=simpleNumber(answer);
 if(Number.isFinite(number)){
  const attempt=simpleNumber(value);
  return Number.isFinite(attempt)&&Math.abs(number-attempt)<=Number.EPSILON*4*Math.max(Math.abs(number),Math.abs(attempt));
 }
 const expected=normalize(answer),actual=normalize(value);
 return expected?expected===actual:String(answer).trim()===String(value).trim();
}
window.StudyCardFormats={labels,tidy,side,shuffle,matches,hasBlank,answerHint};
})();

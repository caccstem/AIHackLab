'use strict';
(()=>{
const norm=(value,locale)=>String(value??'').normalize('NFKC').toLocaleLowerCase(locale||undefined).replace(/[’‘]/g,"'").replace(/[\p{P}\p{S}]/gu,' ').replace(/\s+/g,' ').trim();
const hash=text=>{let h=2166136261;for(const c of text){h^=c.codePointAt(0);h=Math.imul(h,16777619)}return (h>>>0).toString(36)};
const int=(rng,a,b)=>a+Math.floor(rng()*(b-a+1));
const gcd=(a,b)=>{a=Math.abs(a);b=Math.abs(b);while(b){const t=b;b=a%b;a=t}return a||1};
const fraction=(n,d)=>{const g=gcd(n,d);return d/g===1?String(n/g):(n/g)+'/'+(d/g)};
function number(value){const text=String(value).normalize('NFKC').trim().replace(/−/g,'-').replace(/[⁄∕]/g,'/').replace(/[٠-٩]/g,c=>String(c.codePointAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.codePointAt(0)-1776));let m=text.match(/^([+-]?\d+)\s*\/\s*([+-]?\d+)$/);if(m)return Number(m[2])?Number(m[1])/Number(m[2]):NaN;m=text.match(/^([+-]?\d+)\s+(\d+)\s*\/\s*(\d+)$/);if(m)return Number(m[3])?Number(m[1])+(m[1].startsWith('-')?-1:1)*Number(m[2])/Number(m[3]):NaN;return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)?Number(text):NaN}
function check(q,value){if(q.saved&&window.StudyCardFormats)return (q.answers||[q.answer]).some(answer=>window.StudyCardFormats.matches(answer,value));if(q.kind==='number'){const n=number(value);return Number.isFinite(n)&&Math.abs(n-q.value)<=(Number.isInteger(q.value)?0:1e-9*Math.max(1,Math.abs(q.value)))}if(q.kind==='language'){const parts=String(value).split(/[;；؛\n]+/).map(part=>norm(part,q.locale));return parts.length===q.groups.length&&q.groups.every((choices,i)=>choices.some(answer=>norm(answer,q.locale)===parts[i]))}return (q.answers||[q.answer]).some(answer=>norm(answer)===norm(value))}
function progress(old,correct,key){const p={level:1,streak:0,correct:0,attempts:0,recent:[],...old};p.level=Math.min(5,Math.max(1,Number(p.level)||1));p.attempts++;if(correct){p.correct++;p.streak++;if(p.streak>=3){p.level=Math.min(5,p.level+1);p.streak=0}}else{p.level=Math.max(1,p.level-1);p.streak=0}p.recent=[...(Array.isArray(p.recent)?p.recent:[]).filter(k=>k!==key),key].slice(-30);return p}
function mathQuestion(deck,level=1,rng=Math.random){const id=deck.id||'',lim=[0,10,25,50,100,500][level]||10,n=()=>int(rng,1,lim),signed=()=>int(rng,level>=3?-lim:1,lim),a=n(),b=n(),x=signed();let prompt='',value=0,answer='',explanation='';
if(id.includes('place-value')){const unit=10**Math.min(4,level),v=int(rng,10,10**(level+2));prompt='Round '+v+' to the nearest '+unit+'.';value=Math.round(v/unit)*unit;explanation='Divide by the place value, round, then multiply back.'}
else if(id.includes('fractions')){const d=int(rng,2,level*8+3),e=int(rng,2,level*8+3),c=int(rng,1,d),f=int(rng,1,e);prompt='Add '+c+'/'+d+' + '+f+'/'+e+'.';value=c/d+f/e;answer=fraction(c*e+f*d,d*e);explanation='Use a common denominator, add numerators, then simplify.'}
else if(id.includes('decimals-and-percentages')){const p=int(rng,1,level*15+10),v=n()*10;prompt='Find '+p+'% of '+v+'.';value=p*v/100;explanation='Multiply the number by the percent divided by 100.'}
else if(id.includes('ratios')){const d=int(rng,2,15),k=int(rng,2,level*5+2);prompt='Solve x/'+(d*k)+' = '+a+'/'+d+'.';value=a*k;explanation='Multiply both sides by '+(d*k)+'.'}
else if(id.includes('order-of-operations')){const c=n();prompt=level>2?'Evaluate ('+a+' + '+b+') × '+c+'.':'Evaluate '+a+' + '+b+' × '+c+'.';value=level>2?(a+b)*c:a+b*c;explanation='Parentheses come first, then multiplication, then addition.'}
else if(id.includes('negative-numbers')){const c=signed(),d=signed(),times=rng()>.5;prompt='Calculate ('+c+') '+(times?'×':'+')+' ('+d+').';value=times?c*d:c+d;explanation='Track the signs while adding or multiplying.'}
else if(id.includes('exponents-and-square')){const base=int(rng,2,level*3+3),power=int(rng,2,Math.min(4,level+1));const root=rng()>.5;prompt=root?'Find the principal square root of '+base*base+'.':'Evaluate '+base+'^'+power+'.';value=root?base:base**power;explanation=root?'The principal square root is nonnegative.':'An exponent counts repeated multiplication.'}
else if(id.includes('scientific-notation')){const c=int(rng,1,9),p=int(rng,level>=3?-5:1,level+2);prompt='Write '+c+' × 10^'+p+' as an ordinary number.';value=c*10**p;explanation='Move the decimal according to the power of ten.'}
else if(id.includes('algebraic-expressions')){prompt='Evaluate '+a+'x + '+b+' when x = '+x+'.';value=a*x+b;explanation='Substitute the value of x, multiply, then add.'}
else if(id.includes('linear-equations')){prompt='Solve '+a+'x + ('+b+') = '+(a*x+b)+'.';value=x;explanation='Subtract '+b+' from both sides, then divide by '+a+'.'}
else if(id.includes('systems')){const y=signed(),c=int(rng,1,level+1);prompt='Solve for x: x + y = '+(x+y)+' and '+c+'x − y = '+(c*x-y)+'.';value=x;explanation='Add the two equations to eliminate y.'}
else if(id.includes('functions-and-domain')){prompt='If f(x) = '+a+'x² + '+b+', find f('+x+').';value=a*x*x+b;explanation='Square the input, multiply by the coefficient, then add.'}
else if(id.includes('slope')){const m=signed(),dx=int(rng,1,level*3+1),x0=signed(),y0=signed();prompt='Find the slope through ('+x0+', '+y0+') and ('+(x0+dx)+', '+(y0+m*dx)+').';value=m;explanation='Slope is change in y divided by change in x.'}
else if(id.includes('quadratic-equations')){const r=signed(),s=r+int(rng,1,lim);prompt='Find the larger root of x² + ('+(-(r+s))+')x + ('+r*s+') = 0.';value=s;explanation='The roots are '+r+' and '+s+'; choose the larger.'}
else if(id.includes('factoring')){const r=int(rng,1,lim),s=r+int(rng,1,lim);prompt='Factor x² + '+(r+s)+'x + '+r*s+'. In (x + r)(x + s), what is the larger of r and s?';value=s;explanation='Find two numbers with product '+r*s+' and sum '+(r+s)+'.'}
else if(id.includes('polynomials')){const c=n(),d=n();prompt='What is the coefficient of x² in ('+a+'x + '+b+')('+c+'x + '+d+')?';value=a*c;explanation='The x² term comes from multiplying the two x terms.'}
else if(id.includes('angles')){const v=int(rng,1,89),total=level>2?180:90;prompt='An angle is '+v+'°. Find its '+(total===90?'complement':'supplement')+' in degrees.';value=total-v;explanation='Subtract the angle from '+total+'°.'}
else if(id.includes('triangles')){const c=int(rng,10,80),d=int(rng,10,80);prompt='A triangle has angles '+c+'° and '+d+'°. Find its third angle in degrees.';value=180-c-d;explanation='A Euclidean triangle’s interior angles total 180°.'}
else if(id.includes('pythagorean')){const t=[[3,4,5],[5,12,13],[8,15,17]][int(rng,0,Math.min(2,level-1))],k=n();prompt='A right triangle has legs '+t[0]*k+' and '+t[1]*k+'. Find the hypotenuse.';value=t[2]*k;explanation='Square both legs, add them, then take the square root.'}
else if(id.includes('circles')){const radius=n(),area=rng()>.5;prompt='A circle has radius '+radius+'. Its '+(area?'area':'circumference')+' is kπ. Find k.';value=area?radius**2:2*radius;explanation=area?'Area is πr².':'Circumference is 2πr.'}
else if(id.includes('area-surface')){const c=n();prompt=level>2?'Find the volume of a rectangular prism with side lengths '+a+', '+b+', and '+c+'.':'Find the area of a rectangle with side lengths '+a+' and '+b+'.';value=level>2?a*b*c:a*b;explanation='Multiply the given lengths; use square units for area and cubic units for volume.'}
else if(id.includes('probability')){const total=int(rng,3,level*20+5),red=int(rng,1,total-1);prompt='A bag has '+total+' equally likely tokens, '+red+' of them red. What is the probability of drawing red?';value=red/total;answer=fraction(red,total);explanation='Favorable outcomes divided by all equally likely outcomes.'}
else if(id.includes('statistics')){const values=Array.from({length:level+2},n);prompt='Find the mean of '+values.join(', ')+'.';const sum=values.reduce((s,v)=>s+v,0);value=sum/values.length;answer=fraction(sum,values.length);explanation='Add the values, then divide by their count.'}
else if(id.includes('trigonometry')){const base=[0,90,180,270][int(rng,0,3)],angle=base+360*int(rng,level>2?-10:0,level*5),sine=rng()>.5;prompt='Find '+(sine?'sin':'cos')+'('+angle+'°).';value=(sine?[0,1,0,-1]:[1,0,-1,0])[base/90];explanation='Reduce the angle by whole turns, then use the unit circle.'}
else if(id.includes('logarithms')){const base=int(rng,2,Math.min(12,level*2+2)),power=int(rng,1,Math.min(6,level+1));prompt='Find log base '+base+' of '+base**power+'.';value=power;explanation='Ask what power of '+base+' gives '+base**power+'.'}
else if(id.includes('limits')){prompt='Find the limit as x approaches '+x+' of '+a+'x + '+b+'.';value=a*x+b;explanation='This polynomial is continuous, so substitute the input.'}
else if(id.includes('derivatives')){const p=int(rng,2,level+2),point=int(rng,1,Math.min(8,level+2));prompt='For f(x) = '+a+'x^'+p+', find f′('+point+').';value=a*p*point**(p-1);explanation='The derivative is '+a*p+'x^'+(p-1)+'. Then substitute '+point+'.'}
else if(id.includes('integrals')){const bound=int(rng,1,lim);prompt='Evaluate the definite integral of '+a+'x from 0 to '+bound+'.';value=a*bound**2/2;explanation='An antiderivative is '+a+'x²/2. Evaluate at the upper bound and subtract the value at 0.'}
else if(id.includes('vectors')){const c=signed(),d=signed();prompt='Find the dot product of ('+a+', '+b+') and ('+c+', '+d+').';value=a*c+b*d;explanation='Multiply matching components, then add.'}
else if(id.includes('sequences')){const difference=signed(),term=int(rng,2,lim+2);prompt='An arithmetic sequence starts at '+a+' with common difference '+difference+'. Find term '+term+'.';value=a+(term-1)*difference;explanation='Use first term + (n − 1) × common difference.'}
else if(id.includes('complex')){const c=signed(),d=signed(),multiply=level>2;prompt='Find the real part of ('+a+' + '+b+'i) '+(multiply?'×':'+')+' ('+c+' + '+d+'i).';value=multiply?a*c-b*d:a+c;explanation=multiply?'Expand and use i² = −1; collect the real terms.':'Add the real components.'}
else if(id.includes('counting')){const people=int(rng,3,level*100+3);prompt='How many distinct pairs can be chosen from '+people+' people?';value=people*(people-1)/2;explanation='Use n(n − 1)/2, since pair order does not matter.'}
else if(id.includes('factors-multiples')){const g=int(rng,1,level*10+2),c=n()*g,d=n()*g;prompt='Find the greatest common factor of '+c+' and '+d+'.';value=gcd(c,d);explanation='Find the largest positive integer dividing both numbers.'}
else return null;
if(!Number.isFinite(value))return null;return {key:'m:'+hash(prompt),prompt,kind:'number',value,answer:answer||String(value),explanation,instruction:'Use digits, a decimal point, or a fraction. Equivalent fractions are accepted.',hint:level===1?explanation:'',source:'Generated math variation'};
}
const stop=new Set('the a an and or to in on of is are with by for as it its that this from at can be each both some into has have not than then their they when what which using through does do also one all'.split(' '));
function clozeQuestion(cards,level=1,rng=Math.random){if(!cards.length)return null;const card=cards[int(rng,0,cards.length-1)],saved=savedFormatQuestion(card,rng);if(saved)return saved;const matches=[...String(card.answer).matchAll(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)].filter(m=>(m[0].length>=3||/^\d+$/.test(m[0]))&&!stop.has(norm(m[0])));if(!matches.length)return {key:'c:'+hash(card.question+'|'+card.answer),prompt:card.question,kind:'text',answer:card.answer,answers:[card.answer],explanation:card.answer,instruction:window.StudyCardFormats?.answerHint(card.answer)||'Type the saved answer. Case and punctuation are ignored.',source:'Your saved card'};const count=Math.min(matches.length,level<=2?1:level-1);const pool=matches.slice();const selected=[];while(selected.length<count)selected.push(pool.splice(int(rng,0,pool.length-1),1)[0]);selected.sort((a,b)=>a.index-b.index);let text=card.answer;for(const m of selected.slice().reverse())text=text.slice(0,m.index)+'____'+text.slice(m.index+m[0].length);const answer=selected.map(m=>m[0]).join(' ');return {key:'c:'+hash(card.question+'|'+text),prompt:card.question,context:text,kind:'text',answer,explanation:card.answer,instruction:count>1?'Type '+count+' missing words in order, separated by spaces.':
 (window.StudyCardFormats?.answerHint(answer,{blank:true})||'Type the missing word.'),hint:level===1&&answer.length>2?'First letter: '+[...answer][0]:'',source:'Recall from your saved card'};}
function reverseCardQuestion(cards,rng){
 cards=cards.filter(card=>!card.oneWay);
 if(!cards.length)return null;
 const card=cards[int(rng,0,cards.length-1)],formats=window.StudyCardFormats;
 if(!formats)return null;
 const face=formats.side(card,true,cards);
 const example=!!card.example&&card.example===card.reverseAnswer;
 const multiple=face.format==='multiple-choice';
 return {key:'reverse:'+hash(card.question+'|'+card.answer),prompt:face.question,kind:'text',saved:true,answer:face.answer,
  answers:[face.answer],choices:multiple?formats.shuffle(face.choices,rng):[],
  instruction:multiple?'Choose the full example sentence.':formats.answerHint(face.answer,{reverse:true,example,term:!!card.term&&!example}),
  source:'Saved card · Back to front',explanation:''};
}
function savedFormatQuestion(card,rng){
 const formats=window.StudyCardFormats,formatted=card?.format&&formats?.tidy(card);
 if(!formatted)return null;
 const {question,answer,format,choices}=formatted;
 return {key:'saved:'+hash(question+'|'+answer+'|'+format),prompt:question,kind:'text',saved:true,answer,
  answers:[answer],choices:format==='multiple-choice'?formats.shuffle(choices,rng):[],
  explanation:card.solution||formatted.example||'',source:'Your saved card',
  instruction:format==='multiple-choice'?'Choose the correct answer.':
   formats.answerHint(answer,{blank:format==='fill-in-the-blank'})};
}
function nextCard({cards,deck,level=1,seen=new Set(),rng=Math.random,direction='front'}){
 for(let attempt=0;attempt<200;attempt++){
  // Alternate directions on retries so a constant RNG cannot hide an unreviewed side.
  const reverse=direction==='back'||(direction==='both'&&(seen.size+attempt)%2===1);
  const q=reverse?reverseCardQuestion(cards,rng):
   (deck&&deck.subject==='Math'?mathQuestion(deck,level,rng):null)||clozeQuestion(cards,level,rng);
  if(q&&!seen.has(q.key)){seen.add(q.key);return q}
 }
 return null;
}
function languageQuestion(language,level=1,rng=Math.random){const count=level<=2?1:Math.min(4,level-1),pool=language.words.slice(),chosen=[];while(chosen.length<count&&pool.length)chosen.push(pool.splice(int(rng,0,pool.length-1),1)[0]);const prompt=language.code==='en'?'Write the English word'+(count>1?'s':'')+' for: '+chosen.map(w=>w.clue).join(' ; '):'Translate into '+language.name+': '+chosen.map(w=>w.english).join(' ; ');const groups=chosen.map(w=>w.answers);return {key:'l:'+language.code+':'+chosen.map(w=>w.id).join('-'),prompt,groups,locale:language.code,kind:'language',answer:groups.map(a=>a[0]).join(' ; '),explanation:'Accepted examples: '+groups.map(a=>a.join(' / ')).join(' ; '),instruction:count>1?'Keep the same order. Separate each answer with a semicolon (;).':'Type one answer. Use the target script or a listed romanization. Accents and script distinctions are preserved.',hint:level===1?'First character: '+[...groups[0][0]][0]:'',source:'Beginner vocabulary · '+language.name};}
function nextLanguage({language,level=1,seen=new Set(),rng=Math.random}){for(let i=0;i<200;i++){const q=languageQuestion(language,level,rng);if(!seen.has(q.key)){seen.add(q.key);return q}}return null}
window.StudyPractice={norm,number,check,progress,mathQuestion,clozeQuestion,nextCard,languageQuestion,nextLanguage};
})();

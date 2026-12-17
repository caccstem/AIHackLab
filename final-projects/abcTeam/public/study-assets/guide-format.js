'use strict';
(()=>{
 const markdown=window.markdownit({html:false,breaks:true});
 const mathOptions={output:'mathml',trust:false,maxExpand:100,maxSize:10};
 const renderMath=(source,displayMode)=> {
  try{return window.katex.renderToString(source,{...mathOptions,displayMode})}
  catch{return markdown.utils.escapeHtml(source)}
 };
 function closing(source,delimiter,start,end){
  for(let index=source.indexOf(delimiter,start);index>=0&&index<end;index=source.indexOf(delimiter,index+delimiter.length)){
   let escapes=0;
   while(source[index-escapes-1]==='\\')escapes++;
   if(escapes%2===0)return index;
  }
  return -1;
 }
 markdown.inline.ruler.before('escape','guide_math',(state,silent)=>{
  const start=state.pos,opening=/^(\$\$|\$|\\\(|\\\[)/.exec(state.src.slice(start,state.posMax))?.[0];
  if(!opening)return false;
  const delimiters={'\\(':'\\)','\\[':'\\]'};
  const endDelimiter=delimiters[opening]||opening;
  const contentStart=start+opening.length;
  if(opening==='$'&&/\s/.test(state.src[contentStart]||' '))return false;
  const end=closing(state.src,endDelimiter,contentStart,state.posMax);
  if(end<0||end===contentStart)return false;
  if(opening==='$'&&(/\s/.test(state.src[end-1])||/\d/.test(state.src[end+1]||'')))return false;
  if(!silent){
   const token=state.push('guide_math','',0);
   token.content=state.src.slice(contentStart,end).trim();
   token.meta=opening==='$$'||opening==='\\[';
  }
  state.pos=end+endDelimiter.length;
  return true;
 });
 markdown.block.ruler.before('fence','guide_math_block',(state,start,end,silent)=>{
  const offset=state.bMarks[start]+state.tShift[start];
  const opening=/^(\$\$|\\\[)/.exec(state.src.slice(offset,state.eMarks[start]))?.[0];
  if(!opening||state.sCount[start]-state.blkIndent>=4)return false;
  const delimiter=opening==='$$'?'$$':'\\]';
  const first=offset+opening.length;
  for(let row=start;row<end;row++){
   const close=closing(state.src,delimiter,row===start?first:state.bMarks[row],state.eMarks[row]);
   if(close<0)continue;
   if(state.src.slice(close+delimiter.length,state.eMarks[row]).trim())return false;
   if(silent)return true;
   const token=state.push('guide_math_block','',0);
   token.content=state.src.slice(first,close).trim();
   token.map=[start,row+1];
   state.line=row+1;
   return true;
  }
  return false;
 },{alt:['paragraph','reference','blockquote','list']});
 markdown.renderer.rules.guide_math=(tokens,index)=>renderMath(tokens[index].content,tokens[index].meta);
 markdown.renderer.rules.guide_math_block=(tokens,index)=>'<div class="guide-math-display">'+renderMath(tokens[index].content,true)+'</div>\n';
 window.StudyGuideFormat={
  block(element,value){element.innerHTML=markdown.render(value)},
  inline(element,value){element.innerHTML=markdown.renderInline(value)}
 };
})();

// Only fetch public web origins. Never forward the visitor's cookies or credentials.
function publicURL(value:string) {
 const url=new URL(value);
 const host=url.hostname.toLowerCase();
 if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port||
    !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,63}$/.test(host)||
    /\.(localhost|local|internal|lan|home|test|invalid|onion|arpa)$/.test(host)){
  throw Error('Use a public website address.');
 }
 url.hash='';
 return url;
}

async function readBounded(response:Response){
 const max=8*1024*1024;
 const reader=response.body?.getReader();
 if(!reader)throw Error('Empty response.');
 const pieces:Uint8Array[]=[];
 let length=0;
 while(true){
  const {value,done}=await reader.read();
  if(done)break;
  length+=value.length;
  if(length>max){await reader.cancel();throw Error('The linked file exceeds 8 MB.')}
  pieces.push(value);
 }
 const bytes=new Uint8Array(length);
 let offset=0;
 for(const part of pieces){bytes.set(part,offset);offset+=part.length}
 return bytes;
}

export async function importLink(value:string){
 try{
  let url=publicURL(value);
  const doc=url.hostname==='docs.google.com' && url.pathname.match(/^\/document\/d\/([\w-]+)(?:\/|$)/);
  if(doc)url=new URL('https://docs.google.com/document/d/'+doc[1]+'/export?format=txt');
  const signal=AbortSignal.timeout(15000);
  for(let step=0;step<5;step++){
   if(url.hostname==='accounts.google.com')throw Error('This document requires sign-in.');
   const res=await fetch(url,{redirect:'manual',signal,headers:{Accept:'text/html,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,*/*;q=0.5'}});
   if(res.status>=300&&res.status<400&&res.headers.has('location')){
    await res.body?.cancel();
    url=publicURL(new URL(res.headers.get('location')!,url).href);
    continue;
   }
   if(!res.ok)throw Error('The website denied access or could not be reached.');
   const type=res.headers.get('content-type')?.split(';')[0].toLowerCase()||'';
   const bytes=await readBounded(res);
   const format=type==='application/pdf'?'pdf':type.includes('wordprocessingml')?'docx':
    type==='application/octet-stream'?url.pathname.match(/\.(pdf|docx)$/i)?.[1]?.toLowerCase():null;
   if(format){
    let data='';
    for(let i=0;i<bytes.length;i+=24576)data+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
    return {format,data};
   }
   if(type==='text/html'||type==='application/xhtml+xml'){
    const clean=new HTMLRewriter()
      .on('script,style,head,noscript,nav,footer,svg,template,iframe,[hidden]',{element(el){el.remove()}})
      .transform(new Response(bytes,{headers:{'content-type':'text/html'}}));
    let text='';
    const parsed=new HTMLRewriter().on('p,div,br,li,h1,h2,h3,h4,tr,td,section,article',{element(){text+='\n'}})
      .onDocument({text(chunk){text+=chunk.text}}).transform(clean);
    await parsed.arrayBuffer();
    return {text:text.replace(/[ \t]+/g,' ').replace(/\s*\n\s*/g,'\n').trim().slice(0,100000)};
   }
   if(type.startsWith('text/')||type==='application/json')return {text:new TextDecoder().decode(bytes).slice(0,100000)};
   throw Error('Use a public webpage, text file, PDF or Word document.');
  }
  throw Error('Too many redirects.');
 }catch(error){
  return {error:error instanceof Error && error.message.length<100?error.message:'Cannot read this page. Try pasting its text.'};
 }
}

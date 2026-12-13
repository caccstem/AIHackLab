import { env, pipeline, TextStreamer } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';

env.allowLocalModels=false;
env.backends.onnx.wasm.numThreads=1;
const model='onnx-community/Qwen2.5-0.5B-Instruct';
let generator;

self.onmessage=async ({data})=>{
 const {id,type,messages,maxTokens}=data;
 try{
  if(type==='load'){
   generator??=await pipeline('text-generation',model,{
    device:'wasm',dtype:'q4',
    progress_callback:event=>{
     if(event.status==='progress')self.postMessage({id,progress:event.progress/100});
    }
   });
   self.postMessage({id,value:true});
   return;
  }
  if(!generator)throw Error('Download the CPU model first.');
  let tokens=0,partial='',reportedLength=0;
  self.postMessage({id,phase:'reading'});
  const streamer=new TextStreamer(generator.tokenizer,{
   skip_prompt:true,
   callback_function:text=>{
    partial+=text;
    if(partial.length-reportedLength>=30){
     reportedLength=partial.length;
     self.postMessage({id,tokens,partial});
    }
   },
   token_callback_function:chunk=>{
    tokens+=chunk.length;
    if(tokens%8===0)self.postMessage({id,tokens,partial});
   }
  });
  const [result]=await generator(messages,{
   max_new_tokens:maxTokens,do_sample:false,return_full_text:false,streamer
  });
  const generated=result?.generated_text;
  const value=typeof generated==='string'?generated:generated?.at(-1)?.content;
  if(!value)throw Error('The CPU model did not finish the draft. Try a shorter request.');
  self.postMessage({id,tokens,partial:value});
  self.postMessage({id,value});
 }catch(error){self.postMessage({id,error:error.message||'Browser AI failed.'})}
};

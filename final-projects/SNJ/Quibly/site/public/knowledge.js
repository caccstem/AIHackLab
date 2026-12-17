/* Host-managed knowledge imports. Extraction stays in the browser except public link fetching. */
(() => {
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const scripts = new Map();

  let importWorkspace, importKind = 'text', busy = false, readerWorker = null;
  const html = `<dialog id="knowledge-dialog" class="rule-dialog knowledge-dialog" aria-labelledby="knowledge-import-title"><form id="knowledge-import-form">
    <h2 id="knowledge-import-title">Add event information</h2><p class="scan-note">Review the imported text in Event notes, then save it to make it available to your local model.</p>
    <div id="knowledge-text-fields"><label class="field-label" for="knowledge-title">Source title (optional)</label><input id="knowledge-title" maxlength="200" placeholder="Event schedule"><label class="field-label" for="knowledge-text">Paste information</label><textarea id="knowledge-text" rows="10" maxlength="100000" placeholder="Paste schedules, instructions, policies, or any event details…"></textarea></div>
    <div id="knowledge-link-fields" hidden><label class="field-label" for="knowledge-links">Public links, one per line</label><textarea id="knowledge-links" rows="7" placeholder="https://example.com/event-info"></textarea><p class="scan-note">Add up to 10 public website, Google Doc, PDF, or Word links. Private pages and sites that require sign-in cannot be read.</p></div>
    <div id="knowledge-file-fields" hidden><label class="field-label" for="knowledge-files">Choose files</label><input id="knowledge-files" type="file" multiple><p id="knowledge-file-hint" class="scan-note"></p></div>
    <pre id="knowledge-progress" role="status" aria-live="polite"></pre><p id="knowledge-import-error" role="alert"></p>
    <div class="form-bottom"><button type="button" class="secondary-button" id="close-knowledge">Cancel</button><button class="primary-button" id="import-knowledge">Import for review</button></div>
  </form></dialog>`;
  document.body.insertAdjacentHTML('beforeend',html);
  const dialog = document.querySelector('#knowledge-dialog');
  const progress = value => { document.querySelector('#knowledge-progress').textContent = value; };
  function loadScript(path) {
    if (!scripts.has(path)) scripts.set(path,new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src=path;script.onload=resolve;
      script.onerror=()=>{scripts.delete(path);script.remove();reject(new Error('Could not load the file reader. Check your connection and try again.'));};document.head.appendChild(script);
    }));
    return scripts.get(path);
  }
  async function worker() {
    if (!readerWorker) {
      await loadScript('vendor/tesseract.min.js');
      readerWorker = await Tesseract.createWorker('eng',1,{workerPath:location.origin+'/vendor/worker.min.js',workerBlobURL:false,
        corePath:location.origin+'/vendor/tesseract-core-lstm.wasm.js',
        langPath:location.origin+'/vendor',gzip:false,
        logger:message=>{if(message.status)progress(`${message.status} ${Math.round((message.progress || 0)*100)}%`);}});
    }
    return readerWorker;
  }
  async function ocr(image) {
    const recognizer=await worker();
    const result=await recognizer.recognize(image);
    return result.data.text;
  }
  async function documentText(bytes, format, name) {
    if (format === 'pdf') {
      const pdfjs=await import(new URL('vendor/pdf.mjs',document.baseURI).href);
      pdfjs.GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.mjs',document.baseURI).href;
      const task=pdfjs.getDocument({data:bytes,isEvalSupported:false});
      const pdf=await task.promise;
      try {
        if(pdf.numPages>50)throw new Error(`${name}: please upload 50 pages or fewer.`);
        const pages=[];
        for(let i=1;i<=pdf.numPages;i++) {
          progress(`Reading ${name}: page ${i} of ${pdf.numPages}`);
          const page=await pdf.getPage(i);const words=await page.getTextContent();
          let text=words.items.map(item=>item.str+(item.hasEOL?'\n':' ')).join('').trim();
          if(!text) {
            const size=page.getViewport({scale:1});const viewport=page.getViewport({scale:Math.min(1.8,2600/Math.max(size.width,size.height))});
            const canvas=document.createElement('canvas');canvas.width=viewport.width;canvas.height=viewport.height;
            await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
            text=await ocr(canvas);
          }
          if(text.trim())pages.push(`[Page ${i}]\n${text}`);page.cleanup();
        }
        return pages.join('\n\n');
      } finally { await task.destroy(); }
    }
    if(format==='docx') {
      await loadScript('vendor/mammoth.browser.min.js');
      return (await mammoth.extractRawText({arrayBuffer:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)})).value;
    }
    return new TextDecoder().decode(bytes);
  }
  async function readFile(file, kind) {
    if(file.size>8*1024*1024)throw new Error(`${file.name}: files must be 8 MB or smaller.`);
    if(kind==='image') {
      if(!/^image\/(png|jpeg|webp)$/.test(file.type))throw new Error(`${file.name}: choose a PNG, JPEG, or WebP image.`);
      const image=new Image();const url=URL.createObjectURL(file);
      try {
        image.src=url;await image.decode();
        const scale=Math.min(1,2400/Math.max(image.width,image.height));
        const canvas=document.createElement('canvas');canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);
        canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
        return await ocr(canvas);
      } finally {URL.revokeObjectURL(url);}
    }
    const extension=file.name.split('.').pop().toLowerCase();
    if(!['pdf','docx','txt','md','csv','json'].includes(extension))throw new Error(`${file.name}: use PDF, DOCX, TXT, Markdown, CSV, or JSON.`);
    return documentText(new Uint8Array(await file.arrayBuffer()),extension,file.name);
  }
  function open(workspace,kind) {
    if(busy)return;
    importWorkspace=workspace;importKind=kind;
    document.querySelector('#knowledge-import-form').reset();document.querySelector('#close-knowledge').textContent='Cancel';
    document.querySelector('#knowledge-import-error').textContent='';progress('');
    document.querySelector('#knowledge-import-title').textContent={text:'Paste event information',link:'Import links',image:'Read images',document:'Import documents'}[kind];
    document.querySelector('#knowledge-text-fields').hidden=kind!=='text';
    document.querySelector('#knowledge-link-fields').hidden=kind!=='link';
    document.querySelector('#knowledge-file-fields').hidden=!['image','document'].includes(kind);
    document.querySelector('#knowledge-title').required=false;document.querySelector('#knowledge-text').required=kind==='text';
    document.querySelector('#knowledge-links').required=kind==='link';document.querySelector('#knowledge-files').required=['image','document'].includes(kind);
    document.querySelector('#knowledge-files').accept=kind==='image'?'image/png,image/jpeg,image/webp':'.pdf,.docx,.txt,.md,.csv,.json';
    document.querySelector('#knowledge-file-hint').textContent=kind==='image'?'Choose up to 10 images. English text is read automatically; review it for OCR errors.':'Choose up to 10 documents, 8 MB each. PDFs can have up to 50 pages. Scanned pages use text recognition.';
    dialog.showModal();
  }
  document.querySelector('#close-knowledge').addEventListener('click',()=>{if(!busy)dialog.close();});
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault()});
  const get=id=>document.getElementById('knowledge-'+id);
  async function readLink(url){
    const source=await workspaceAPI('import-link',{workspaceId:importWorkspace.id,url});
    if(source.format){
      const bytes=Uint8Array.from(atob(source.data),c=>c.charCodeAt(0));
      return documentText(bytes,source.format,'Linked document');
    }
    return source.text;
  }
  get('import-form').addEventListener('submit',async event=>{
    event.preventDefault();
    if(busy)return;
    const kind=importKind, w=importWorkspace;
    const jobs=kind==='text'?[get('title').value.trim()]:kind==='link'?
      get('links').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean):Array.from(get('files').files);
    const error=get('import-error');
    error.textContent='';
    if(!jobs.length||jobs.length>10){error.textContent='Choose between one and ten sources.';return}
    const controls=Array.from(event.target.elements);
    busy=true;
    controls.forEach(el=>el.disabled=true);
    const entries=[],errors=[];
    try{
      for(const [index,item] of jobs.entries()){
        const title=kind==='link'?'Link '+(index+1):kind==='text'?item:item.name;
        progress('Reading '+(title||'notes')+' ('+(index+1)+' of '+jobs.length+')…');
        try{
          const value=kind==='text'?get('text').value:kind==='link'?await readLink(item):await readFile(item,kind);
          if(!value?.trim())throw Error('No readable text found. Try another source or paste the text.');
          const name=kind==='link'?new URL(item).hostname:title;
          entries.push([name,value.trim()].filter(Boolean).join('\n'));
        }catch(err){errors.push((title||'Text')+' — '+err.message)}
      }
      if(!entries.length){error.textContent=errors.join('\n');return}
      const previous=drafts.get(w.id);
      const text=[previous?.text??w.notes,...entries].filter(Boolean).join('\n\n');
      drafts.set(w.id,{text,revision:previous?.revision??w.revision});
      dialog.close();
      if(selectedId===w.id && activeTab==='knowledge'){
        renderWorkspaces();
        const field=document.querySelector('#notes');
        field.focus();
        field.setSelectionRange(text.length,text.length);
        const limit=new TextEncoder().encode(text).length>12000;
        document.querySelector('#import-status').textContent=[limit?
          'Shorten the notes to 12,000 bytes before saving.':'Review the imported text, then save your notes.',...errors].join('\n');
      }
    }finally{
      if(readerWorker){readerWorker.terminate();readerWorker=null}
      busy=false;
      controls.forEach(el=>el.disabled=false);
      progress('');
    }
  });
  window.QuiblyKnowledge={open};
})();

/* Profile photos stay in private storage and load through the account API. */
(()=>{
 const animals=['cat','dog','rabbit','panda','bear','fox','tiger','penguin'];
 const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const photos=new Map();let generation=0,self=null;
 const api=(method,body)=>window.AccountStore.social('/api/social/profile-picture',method,body);
 function markup(person={},extra=''){
  const picture=person.picture||'preset:cat',animal=picture.startsWith('preset:')&&animals.includes(picture.slice(7))?picture.slice(7):null;
  const photo=/^photo:[a-f0-9-]{36}$/.test(picture),label=(person.nickname||'Your')+' profile picture';
  return '<span class="profile-picture '+escape(extra)+'"><span class="profile-picture-fallback" aria-hidden="true">'+escape([...(person.nickname||'•')][0])+'</span>'+(animal?'<img src="/profile-pictures/'+animal+'.svg" alt="'+escape(label)+'" loading="lazy">':photo?'<img data-profile-photo="'+escape(picture)+'" alt="'+escape(label)+'" hidden>':'')+'</span>';
 }
 async function hydrate(root){
  const version=generation;
  await Promise.allSettled([...root.querySelectorAll('[data-profile-photo]')].map(async image=>{
   const picture=image.dataset.profilePhoto;
   try{if(!photos.has(picture))photos.set(picture,api('POST',{picture}).then(result=>{if(result.picture!==picture||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(result.dataUrl))throw Error('Invalid picture');return result.dataUrl}));
    const dataUrl=await photos.get(picture);if(version!==generation||image.isConnected===false)return;image.src=dataUrl;image.hidden=false;
   }catch{photos.delete(picture)}
  }));
 }
 async function prepare(file){
  if(!file||file.size>8*1024*1024)throw Error('Choose an image smaller than 8 MB.');
  if(!/^image\/(jpeg|png|webp|gif|heic|heif)$/.test(file.type))throw Error('Choose a JPG, PNG, WebP, GIF, or supported phone photo.');
  const url=URL.createObjectURL(file);
  try{
   const image=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('This image could not be opened. Try a JPG or PNG.'));image.src=url});
   if(!image.naturalWidth||!image.naturalHeight)throw Error('This image could not be opened.');
   const canvas=document.createElement('canvas');canvas.width=320;canvas.height=320;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Photo editing is unavailable in this browser. Choose an animal picture.');
   const side=Math.min(image.naturalWidth,image.naturalHeight);ctx.fillStyle='#ffffff';ctx.fillRect(0,0,320,320);ctx.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,320,320);
   let dataUrl=canvas.toDataURL('image/jpeg',.86);if(dataUrl.length>133300)dataUrl=canvas.toDataURL('image/jpeg',.65);
   if(!dataUrl.startsWith('data:image/jpeg;base64,')||dataUrl.length>133300)throw Error('This image is too detailed to save. Try a smaller or simpler picture.');
   return dataUrl;
  }finally{URL.revokeObjectURL(url)}
 }
 function editor(root,profile,onSaved){
  self=profile;let selected=profile.picture||'preset:cat',imageData=null,processing=false,saving=false,attempt=0;
  root.innerHTML='<section class="profile-picture-editor"><h3>Profile picture</h3><div class="profile-picture-preview-row"><div id="profile-picture-preview"></div><p>Choose an animal or upload your own picture. Photos use a centered square crop; preview it before saving.</p></div><div class="profile-picture-choices" role="group" aria-label="Animal profile pictures">'+animals.map(animal=>'<button type="button" class="picture-choice" data-picture-preset="'+animal+'" aria-label="Choose '+animal+'" aria-pressed="false"><img src="/profile-pictures/'+animal+'.svg" alt=""><span>'+animal.charAt(0).toUpperCase()+animal.slice(1)+'</span></button>').join('')+'</div><label class="picture-upload-label" for="profile-picture-file">Upload a picture <span>JPG, PNG, WebP, GIF, or supported phone photo · up to 8 MB</span></label><input id="profile-picture-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"><div class="picture-editor-actions"><button type="button" class="primary" id="save-profile-picture" disabled>Save picture</button><button type="button" class="secondary" id="reset-profile-picture">Reset preview</button></div><p id="profile-picture-status" role="status" aria-live="polite"></p></section>';
  const q=selector=>root.querySelector(selector),status=q('#profile-picture-status'),file=q('#profile-picture-file'),save=q('#save-profile-picture');
  const version=generation;const active=()=>root.isConnected!==false&&version===generation;
  function draw(){
   if(!active())return;const preview=q('#profile-picture-preview');preview.innerHTML=imageData?'<span class="profile-picture profile-picture-large"><img id="prepared-profile-photo" alt="New picture preview"></span>':markup({...profile,picture:selected},'profile-picture-large');
   if(imageData)q('#prepared-profile-photo').src=imageData;else hydrate(preview);
   root.querySelectorAll('[data-picture-preset]').forEach(button=>{button.setAttribute('aria-pressed',String(selected==='preset:'+button.dataset.picturePreset));button.disabled=processing||saving});
   save.disabled=processing||saving||(!imageData&&selected===profile.picture);file.disabled=processing||saving;q('#reset-profile-picture').disabled=processing||saving;
  }
  root.querySelectorAll('[data-picture-preset]').forEach(button=>button.onclick=()=>{if(saving||processing)return;attempt++;imageData=null;selected='preset:'+button.dataset.picturePreset;status.textContent='Preview ready. Save to use this picture.';draw()});
  file.onchange=async()=>{if(saving||processing||!file.files?.[0])return;const current=++attempt;processing=true;status.textContent='Preparing your picture…';draw();try{const prepared=await prepare(file.files[0]);if(!active()||current!==attempt)return;imageData=prepared;selected='upload';status.textContent='Preview ready. Save to use this picture.'}catch(error){if(active())status.textContent=error.message}finally{processing=false;if(active()){file.value='';draw()}}};
  q('#reset-profile-picture').onclick=()=>{attempt++;imageData=null;selected=profile.picture;status.textContent='Preview reset.';draw()};
  save.onclick=async()=>{if(saving||processing)return;saving=true;status.textContent='Saving your picture…';draw();try{const result=await api('PUT',imageData?{imageData}:{preset:selected.slice(7)});if(!active())return;self=result.profile;profile=result.profile;selected=profile.picture;imageData=null;status.textContent='Profile picture saved!';await onSaved(result.profile)}catch(error){if(active())status.textContent=error.message||'Could not save. Try again.'}finally{saving=false;if(active())draw()}};
  draw();
 }
 async function account(root){
  const version=generation;
  try{const result=await window.AccountStore.social('/api/social/profile');if(version!==generation||root.isConnected===false||!result.profile)return;self=result.profile;root.innerHTML='<div class="account-picture-preview">'+markup(self)+'<b>'+escape(self.nickname)+'</b></div>';hydrate(root)}catch{}
 }
 window.ProfilePictures={markup,hydrate,editor,account,prepare,setSelf(profile){self=profile},getSelf(){return self}};
 window.addEventListener('storage',event=>{if(event.key==='smallsteps-account-v1'||event.key==='smallsteps-v1'){generation++;photos.clear();self=null;document.querySelectorAll('[data-profile-photo]').forEach(image=>{image.removeAttribute('src');image.hidden=true})}});
})();

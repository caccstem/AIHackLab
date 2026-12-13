/* Account bootstrap runs before the learning app so cloud saves cannot be replaced by defaults. */
(()=>{
 const stateKey='smallsteps-v1',accountKey='smallsteps-account-v1';
 let meta=read(accountKey),dirty=!!meta?.pending,busy=false,timer,conflict=false,locked=false,status='Connecting…';
 const button=document.getElementById('account-button');
 function read(key){try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
 function persist(){if(meta)localStorage.setItem(accountKey,JSON.stringify(meta))}
 function label(text){status=text;button.textContent=meta?'My account':'Save account';button.title=text;const el=document.getElementById('account-status');if(el)el.textContent=text;const restore=document.getElementById('account-restore');if(restore)restore.hidden=!conflict}
 async function api(path,method='GET',data,code=meta?.code){
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
  try{const response=await fetch(path,{method,cache:'no-store',signal:controller.signal,headers:{...(code?{'X-SmallSteps-Code':code}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});const result=await response.json();if(!response.ok){const e=new Error(result.error||'Could not connect.');e.status=response.status;throw e}return result}finally{clearTimeout(timeout)}
 }
 function snapshot(){return read(stateKey)||{}}
 async function flush(){
  clearTimeout(timer);if(!meta||busy||!dirty||conflict)return !dirty;
  busy=true;label('Saving progress…');const current=JSON.stringify(snapshot()),code=meta.code;
  try{const result=await api('/api/account','PUT',{data:JSON.parse(current),revision:meta.revision});
   if(locked||meta?.code!==code||read(accountKey)?.code!==code)return false;meta.revision=result.revision;dirty=JSON.stringify(snapshot())!==current;meta.pending=dirty;persist();label(dirty?'Saving progress…':'Progress saved');
  }catch(e){if(e.status===409)conflict=true;label(e.status===409?e.message:'Saved on this device. Connect to the internet and retry syncing.');return false}finally{busy=false}
  if(dirty)timer=setTimeout(flush,500);return !dirty;
 }
 window.AccountStore={async social(path,method='GET',data){if(!meta)throw new Error('Connect with Save account before using Friends.');if(locked)throw new Error('Reload this tab to use the current account.');const code=meta.code;const result=await api(path,method,data,code);if(locked||read(accountKey)?.code!==code)throw new Error('The account changed. Reload before continuing.');return result},save(data){if(locked)return;localStorage.setItem(stateKey,JSON.stringify(data));dirty=true;if(meta){meta.pending=true;persist();label('Saving progress…');clearTimeout(timer);timer=setTimeout(flush,600)}}};
 async function create(){const data=snapshot(),result=await api('/api/accounts','POST',{data},null);dirty=JSON.stringify(snapshot())!==JSON.stringify(data);meta={code:result.code,revision:result.revision,pending:dirty};conflict=false;persist();label('Progress saved');if(dirty)await flush();return result}
 function dialog(){
  const d=document.getElementById('account-dialog');d.innerHTML='<div class="account-panel"><button class="close" id="account-close" aria-label="Close account">×</button><p class="eyebrow">YOUR SMALL STEPS ACCOUNT</p><h2>Your progress, wherever you learn</h2><p>Keep your private user code to return to your lessons, avatar, points, and streak. Anyone with your code can open your account.</p><div id="account-profile-preview"></div><div id="account-code-area"></div><p id="account-status" role="status"></p><button class="secondary" id="account-friends">Your profile & Friends</button><button class="secondary" id="account-retry">Retry saving</button><button class="secondary" id="account-restore" hidden>Restore saved account</button><hr><h3>Log in with a user code</h3><form id="account-login"><label for="account-code-input">Private user code</label><input id="account-code-input" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="SS-…" required><button class="primary" type="submit">Log in</button></form><p id="account-login-status" role="status"></p><p class="account-note">On a shared device, use “Leave this account” when finished. Save your code first; there is no email recovery.</p><button class="secondary" id="account-leave">Leave this account</button><button class="secondary" id="account-download">Download device progress backup</button></div>';
  const area=document.getElementById('account-code-area');
  if(meta){area.innerHTML='<label for="my-user-code">Your user code</label><input id="my-user-code" readonly aria-label="Your private user code"><button class="secondary" id="account-copy">Copy code</button>';document.getElementById('my-user-code').value=meta.code;document.getElementById('account-copy').onclick=async()=>{try{await navigator.clipboard.writeText(meta.code);document.getElementById('account-copy').textContent='Copied!'}catch{const input=document.getElementById('my-user-code');input.focus();input.select();document.getElementById('account-login-status').textContent='Select and copy your code.'}}}
  else area.innerHTML='<p>Your progress is currently on this device. Retry saving to get a private user code.</p>';
  document.getElementById('account-friends').onclick=()=>{d.close();window.FriendsSection?.show('profile');document.querySelector('nav [data-tab="friends"]').click()};
  label(status);document.getElementById('account-close').onclick=()=>d.close();
  document.getElementById('account-retry').onclick=async()=>{try{if(!meta){await create();dialog()}else await flush()}catch{label('Could not connect. Your progress stays on this device. Try again when online.')}};
  const restore=document.getElementById('account-restore');restore.hidden=!conflict;
  restore.onclick=async()=>{if(!confirm('Replace this device’s progress with the latest saved account? Download a device backup first if you want to keep these changes.'))return;try{const result=await api('/api/account');install(meta.code,result)}catch(e){label(e.message)}};
  document.getElementById('account-login').onsubmit=async e=>{e.preventDefault();const input=document.getElementById('account-code-input'),message=document.getElementById('account-login-status'),submit=e.target.querySelector('button');const code=input.value.trim().toUpperCase();submit.disabled=true;message.textContent='Opening account…';try{
   if(dirty&&meta&&!await flush())throw new Error('Your current account has unsaved changes. Retry saving or download a backup before leaving this account.');
   const result=await api('/api/account','GET',undefined,code);install(code,result);
  }catch(e){message.textContent=e.name==='AbortError'?'Could not connect. Please try again.':e.message;submit.disabled=false}};
  document.getElementById('account-leave').onclick=async()=>{if(!confirm('Have you saved your private code? You will need it to open this account again.'))return;if(meta&&dirty&&!await flush()){label('Please sync or download your device backup before leaving.');return}localStorage.removeItem(accountKey);localStorage.removeItem(stateKey);location.reload()};
  document.getElementById('account-download').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='small-steps-progress.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
  if(!d.open)d.showModal();
  window.ProfilePictures?.account(document.getElementById('account-profile-preview'));
 }
 function install(code,result){clearTimeout(timer);localStorage.setItem(stateKey,JSON.stringify(result.data));localStorage.setItem(accountKey,JSON.stringify({code,revision:result.revision,pending:false}));location.reload()}
 button.onclick=dialog;
 window.addEventListener('online',()=>{if(meta)flush();else create().catch(()=>{})});
 window.addEventListener('storage',e=>{if(e.key===accountKey||e.key===stateKey){clearTimeout(timer);locked=true;conflict=true;label('This account changed in another tab. Reload before continuing.');document.getElementById('account-tab-lock').hidden=false}});
 document.getElementById('account-reload').onclick=()=>location.reload();
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush()});
 window.addEventListener('beforeunload',e=>{if(dirty&&meta){e.preventDefault();e.returnValue=''}});
 async function start(){
  try{if(meta){const result=await api('/api/account');if(meta.pending){if(result.revision!==meta.revision){conflict=true;label('Another device saved newer progress. Open My account to restore it or download this device’s backup.')}else{dirty=true;await flush()}}else{localStorage.setItem(stateKey,JSON.stringify(result.data));meta.revision=result.revision;persist();label('Progress saved')}}else await create()}
  catch{label(meta?'Offline · progress stays on this device until it can sync.':'Learning on this device · open Save account to get a code when online.')}
  const script=document.createElement('script');script.src='app.js';script.onload=()=>{document.getElementById('account-loading').hidden=true};script.onerror=()=>{document.getElementById('account-loading').textContent='Could not load the app. Refresh to try again.'};document.body.appendChild(script);
 }
 start();
})();

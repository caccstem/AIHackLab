const {languages,askLocal,savedAnswer,translateAnswer}=globalThis.QuiblyEngine;
'use strict';
const root=document.querySelector('#quibly');
const guest=!root.dataset.email;
const email=root.dataset.email||'Guest';
let guestKey='';
if(guest){
 guestKey=sessionStorage.getItem('quiblyGuest')||Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
 sessionStorage.setItem('quiblyGuest',guestKey);
}
const pinStorage=guest?sessionStorage:localStorage;
const toast=document.querySelector('#toast');
document.querySelector('#account-name').textContent=email;
document.querySelector('#account-avatar').textContent=email[0].toUpperCase();
document.querySelector('#tab-account').textContent=email;
if(!guest)document.querySelector('#logout').onclick=()=>location.assign(root.dataset.logout);
async function workspaceAPI(action,payload={}) {
 const response=await fetch('/api/workspaces',{method:'POST',headers:{'Content-Type':'application/json',...(guest?{'X-Quibly-Guest':guestKey}:{})},body:JSON.stringify({...payload,action})});
 if(response.status===401) throw new Error('Sign in again to continue.');
 const data=await response.json();
 if(!response.ok)throw new Error(data.error||'Could not update this workspace.');
 return data;
}
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2200);
}
setInterval(loadWorkspaces, 5000);

let workspaces = [];
let selectedId = null;
let activeTab = 'chat';
let workspaceMode = 'create';
let loadingWorkspaces = false;
const content = document.querySelector('#workspace-content');
const draftCache = new Map();
const e = escapeHTML;

const languageKey='quiblyReplyLanguage:'+email;
let replyLanguage=localStorage.getItem(languageKey);
if(!Object.hasOwn(languages,replyLanguage))replyLanguage='en';
const abbreviations={en:'ENG','zh-Hans':'中文',es:'ESP',ja:'JPN',ko:'KOR',fr:'FRA',de:'DEU',pt:'POR',ar:'ARA',hi:'HIN'};
function languagePicker(){
 const options=Object.entries(languages).map(([code,[label]])=>
  '<option value="'+code+'" '+(code===replyLanguage?'selected':'')+'>'+label+'</option>').join('');
 return `<label class="reply-language" title="AI reply language"><span aria-hidden="true">${abbreviations[replyLanguage]}</span>
 <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="m2 4 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
 <select id="reply-language" aria-label="AI reply language">${options}</select></label>`;
}
content.addEventListener('change',event=>{
 if(event.target.id!=='reply-language')return;
 replyLanguage=event.target.value;
 event.target.parentElement.querySelector('span').textContent=abbreviations[replyLanguage];
 localStorage.setItem(languageKey,replyLanguage);
});
function displayAnswer(q){
 if(!q.answer){
  const status=q.reviewed?'The AI couldn’t verify an answer in the event notes. Your question is in the host’s inbox.':
   q.waitingForHost?'Your question is in the host’s inbox. Automatic replies are currently unavailable.':
   'Question received. Waiting for a reply…';
  return '<p class="message-text" role="status">'+status+'</p>';
 }
 const translation=q.translation&&q.translation!==q.answer;
 return '<p class="message-text" dir="auto"'+(translation?' lang="'+e(q.language)+'"':'')+'>'+e(q.translation||q.answer)+'</p>'+
  (translation?'<details class="original-answer"><summary>Show original</summary><p class="message-text" dir="auto">'+e(q.answer)+'</p></details>':'');
}
async function loadWorkspaces() {
  if (loadingWorkspaces) return;
  loadingWorkspaces = true;
  try {
    const data = await workspaceAPI('list');
    const changed = JSON.stringify(workspaces) !== JSON.stringify(data.workspaces);
    // Preserve an unsaved note edit when a manual reply appends new material.
    for(const w of data.workspaces){
      const old=workspaces.find(item=>item.id===w.id);
      const draft=drafts.get(w.id);
      if(!old||!draft||draft.revision!==old.revision||w.revision===old.revision)continue;
      if(w.notes.startsWith(old.notes)&&w.notes.slice(old.notes.length).trimStart().startsWith('Q: ')){
        draft.text=[draft.text,w.notes.slice(old.notes.length).trimStart()].filter(Boolean).join('\n\n');
        draft.revision=w.revision;
      }
    }
    for(const w of data.workspaces){
      if(!w.isOwner)continue;
      if(w.device){stopBrowser(w.id);continue}
      const model=localStorage.getItem(preference(w.id));
      if(model&&!hosts.has(w.id))hosts.set(w.id,localHost(model));
      if(!model&&hosts.has(w.id))stopBrowser(w.id);
    }
    workspaces = data.workspaces;
    document.querySelector('#sync-label').textContent = 'Up to date';
    if (changed || !content.innerHTML) renderWorkspaces();
    void processQueue();
  } catch (error) {
    document.querySelector('#sync-label').textContent = 'Connection unavailable';
    if (!content.innerHTML) content.innerHTML = `<div class="page-heading"><p role="alert">${e(error.message)}</p></div>`;
  } finally { loadingWorkspaces = false; }
}

function canHost(workspace) { return Boolean(workspace?.isOwner || workspace?.isHost); }
function pinIcon() {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 3 6 6-4 1-4 4-1 4-3-3-6 6 6-6-3-3 4-1 4-4z"/></svg>';
}
function pinnedIds() {
  try {
    const value = JSON.parse(pinStorage.getItem(`quiblyPins:${email}`) || '[]');
    return Array.isArray(value) ? [...new Set(value.filter(id => typeof id === 'string'))] : [];
  } catch { return []; }
}
function workspaceGroups() {
  const pins = pinnedIds();
  return {
    pinned: pins.map(id => workspaces.find(w => w.id === id)).filter(Boolean),
    owned: workspaces.filter(w => canHost(w) && !pins.includes(w.id)),
    joined: workspaces.filter(w => !canHost(w) && !pins.includes(w.id))
  };
}
function workspaceActions(workspace) {
  const pinned = pinnedIds().includes(workspace.id);
  return `<button type="button" class="workspace-action ${pinned ? 'is-pinned' : ''}" data-pin="${e(workspace.id)}" aria-pressed="${pinned}" aria-label="${pinned ? 'Unpin' : 'Pin'} ${e(workspace.name)}" title="${pinned ? 'Unpin' : 'Pin'} workspace">${pinIcon()}</button>`;
}
function renderSidebar() {
  const groups = workspaceGroups();
  document.querySelector('#workspace-home').classList.toggle('active', !selectedId);
  document.querySelector('#sidebar-workspaces').innerHTML = [
    ['pinned', 'Pinned'], ['owned', 'Hosting'], ['joined', 'Joined Workspaces']
  ].filter(([key])=>!guest||key!=='owned').map(([key, title]) => key === 'pinned' && !groups[key].length ? '' : `<section class="sidebar-group" data-group="${key}"><h2 class="sidebar-group-title">${title}</h2>${groups[key].length ? groups[key].map(w => `<div class="sidebar-workspace ${w.id === selectedId ? 'is-current' : ''}"><button type="button" class="sidebar-workspace-open" data-open="${e(w.id)}" ${w.id === selectedId ? 'aria-current="page"' : ''} title="${e(w.name)}">${e(w.name)}</button><div class="sidebar-workspace-actions">${workspaceActions(w)}</div></div>`).join('') : '<p class="sidebar-empty">No workspaces yet</p>'}</section>`).join('');
}
function workspaceCards(items, owned) {
  if (!items.length) return `<div class="workspace-empty">${owned ? 'Create a workspace for your next event, or open a pinned event above.' : 'Join an event to ask questions, or open a pinned event above.'}</div>`;
  return `<div class="workspace-grid">${items.map(w => `<article class="workspace-card"><button type="button" class="workspace-card-open" data-open="${e(w.id)}"><span class="event-icon">▦</span><h3>${e(w.name)}</h3><p>${e(w.description || 'Your event’s questions and answers, together.')}</p></button><div class="workspace-meta"><span>${w.memberCount} members · ${w.faqs.length} FAQs</span><div class="card-workspace-actions">${workspaceActions(w)}</div></div></article>`).join('')}</div>`;
}

function fitChat(){
  if(!document.body.classList.contains('chat-open'))return;
  const view=window.visualViewport;
  const shell=document.querySelector('#app-shell');
  shell.style.setProperty('--chat-height',(view?.height||innerHeight)+'px');
  shell.style.setProperty('--chat-top',(view?.offsetTop||0)+'px');
}
window.visualViewport?.addEventListener('resize',fitChat);
window.visualViewport?.addEventListener('scroll',fitChat);
window.addEventListener('resize',fitChat);

function renderChat(workspace){
  const mine=workspace.questions.filter(q=>q.mine);
  const current=content.querySelector('.conversation');
  const initial=current?.dataset.room!==workspace.id;
  if(initial){
    content.innerHTML=`<section class="conversation" data-room="${e(workspace.id)}" aria-labelledby="chat-title">
      <header class="chat-header">
        <button class="chat-back" aria-label="All workspaces" title="All workspaces">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>
        </button>
        <h1 id="chat-title"></h1>
        <button class="chat-faq" data-tab="faq">FAQ</button>
        ${languagePicker()}
      </header>
      <div class="event-panel chat-panel" id="event-panel">
        <div class="chat-history" tabindex="0" role="log" aria-label="Conversation"></div>
        <form id="ask-form" class="ask-form">
          <textarea id="chat-question" aria-label="Your question" name="text" rows="1" maxlength="500" placeholder="Ask a question…" required>${e(draftCache.get('ask-'+workspace.id)||'')}</textarea>
          <button class="primary-button">Send</button>
        </form>
        <small class="chat-hint">Questions and answers may be reused. Leave out personal details.</small>
      </div>
    </section>`;
    content.querySelector('.chat-back').onclick=()=>{selectedId=null;renderWorkspaces()};
    const field=content.querySelector('#chat-question');
    field.oninput=()=>{
      field.style.height='auto';
      field.style.height=field.scrollHeight+2+'px';
    };
    field.oninput();
  }
  content.querySelector('#chat-title').textContent=workspace.name;
  const history=content.querySelector('.chat-history');
  const nearBottom=history.scrollHeight-history.clientHeight-history.scrollTop<55;
  const previousTop=history.scrollTop;
  const added=mine.length>history.querySelectorAll('.chat-thread').length;
  const expanded=new Set([...history.querySelectorAll('details[open]')].map(el=>el.closest('article').dataset.id));
  history.innerHTML=mine.length?mine.map(q=>`<article class="chat-thread" data-id="${e(q.id)}"><div class="chat-question"><small>You · ${e(new Date(q.createdAt).toLocaleString())}</small><p class="message-text" dir="auto">${e(q.text)}</p></div><div class="chat-answer"><small>${q.ai?'Host AI · Ollama':'Event team'}</small>${displayAnswer(q)}</div></article>`).join(''):`<div class="chat-welcome"><h2>Ask the event team</h2><p>${e(workspace.description||'Ask about the schedule, location, tickets or other event details.')}</p></div>`;
  history.querySelectorAll('details').forEach(el=>{el.open=expanded.has(el.closest('article').dataset.id)});
  history.scrollTop=initial||nearBottom||added?history.scrollHeight:previousTop;
}

function renderWorkspaces() {
  const workspace = workspaces.find(w => w.id === selectedId);
  renderSidebar();
  const groups = workspaceGroups();
  document.querySelector('#breadcrumb-current').textContent = workspace?.name || 'Workspaces';
  if(workspace?.isOwner && activeTab==='chat')activeTab='inbox';
  if(workspace&&!workspace.isOwner&&['knowledge','inbox'].includes(activeTab))activeTab='chat';
  const chatting=Boolean(workspace&&!workspace.isOwner&&activeTab==='chat');
  document.body.classList.toggle('chat-open',chatting);
  if(chatting){fitChat();return renderChat(workspace)}
  if(!workspace && guest){
    content.innerHTML=`<section class="page-heading"><div>
      <div class="eyebrow">GUEST ACCESS</div>
      <h1>Join an event</h1>
      <p class="subtitle">Use an invite code or scan a QR code to ask questions. Keep this tab open to see your replies.</p>
      <div class="workspace-actions guest-actions">
        <button class="primary-button" data-dialog="join">${workspaces.length?'Join another event':'Continue as guest'}</button>
        <a class="secondary-button" target="_top" href="${e(root.dataset.login)}">Sign in to create a workspace</a>
      </div></div></section>
      ${groups.pinned.length?`<section class="workspace-section"><h2>Pinned</h2>${workspaceCards(groups.pinned,false)}</section>`:''}
      ${groups.joined.length?`<section class="workspace-section"><h2>Joined workspaces</h2>${workspaceCards(groups.joined,false)}</section>`:''}`;
    return;
  }
  if (!workspace) {
    content.innerHTML = `<section class="page-heading"><div><div class="eyebrow">MAKE ROOM FOR YOUR EVENT</div><h1>Your workspaces</h1><p class="subtitle">Bring people together. Answer once, help everyone.</p></div><div class="workspace-actions"><button class="secondary-button" data-dialog="join">Join</button><button class="primary-button" data-dialog="create">＋ Create workspace</button></div></section>${groups.pinned.length ? `<section class="workspace-section" data-home-group="pinned"><h2>Pinned</h2><p class="subtitle">Your favorites, in the order you pinned them.</p>${workspaceCards(groups.pinned, false)}</section>` : ''}<section class="workspace-section"><h2>Hosting</h2><p class="subtitle">Events you create.</p>${workspaceCards(groups.owned, true)}</section><section class="workspace-section"><h2>Joined Workspaces</h2><p class="subtitle">Events you’re part of.</p>${workspaceCards(groups.joined, false)}</section>`;
    return;
  }

  // Upgrade the previous Start answering preference only on the owner's selected workspace.
  const prior=hosts.get(workspace.id);
  if(workspace.isOwner&&workspace.notes&&!workspace.device&&prior&&!tried.has(workspace.id)&&
     !localStorage.getItem(browserOnlyKey(workspace.id))&&!drafts.has(workspace.id)){
    tried.add(workspace.id);
    void connectBackground(workspace,prior.model);
  }
  const pending = workspace.questions.filter(q => !q.answer);
  content.innerHTML = `<section class="page-heading"><div><div class="eyebrow">${workspace.isOwner ? 'YOUR EVENT' : 'EVENT WORKSPACE'}</div><h1>${e(workspace.name)}</h1><p class="subtitle">${e(workspace.description)}</p></div>${workspace.isOwner ? `<div class="invite-box">Invite code <strong>${e(workspace.code)}</strong><small>Share this code with attendees</small><button type="button" class="secondary-button share-invite" data-share="${e(workspace.id)}">Show QR code</button></div>` : ''}</section><div class="workspace-tabs" role="tablist" aria-label="Workspace tabs">${(workspace.isOwner ? [['inbox',`Owner inbox (${pending.length})`],['knowledge','Knowledge'],['faq','FAQ']] : [['chat','Chat'],['faq','FAQ']]).map(([key,label]) => `<button role="tab" aria-selected="${activeTab === key}" data-tab="${key}" class="${activeTab === key ? 'selected' : ''}">${e(label)}</button>`).join('')}</div><section class="event-panel" id="event-panel"></section>`;
  const panel = document.querySelector('#event-panel');
  if(activeTab==='knowledge') return renderKnowledge(panel,workspace);
  if (activeTab === 'faq') {
    panel.innerHTML = `<h2>Frequently asked questions</h2><p class="subtitle">Approved answers appear here after 8 matching questions from at least 2 people.</p>${workspace.faqs.length ? workspace.faqs.map(f => `<article class="faq-item"><span class="status-pill">Asked ${f.count} times</span><h3>${e(f.question)}</h3><p class="message-text">${e(f.answer)}</p></article>`).join('') : '<div class="workspace-empty">No FAQs yet. Common questions will appear here.</div>'}`;
  } else if (activeTab === 'inbox') {
    panel.innerHTML = `<h2>Review & reply</h2><div class="background-host">${backgroundUI(workspace)}<p role="status" id="background-status"></p></div><p class="subtitle">Manual replies save the question and answer to Event notes for future attendees. Leave out private details.</p>${pending.length ? pending.map(q => `<article class="question-item"><small>${e(q.author)} · ${e(new Date(q.createdAt).toLocaleString())} · ${e(languages[q.language]?.[1]||"English")}</small><h3>${e(q.text)}</h3><p class="scan-note" role="status" id="state-${e(q.id)}">${e(questionStatus(workspace,q))}</p><form data-answer="${e(q.id)}"><label class="field-label" for="draft-${e(q.id)}">${q.suggestion ? 'Suggested draft from a saved answer' : 'Your answer'}</label><textarea id="draft-${e(q.id)}" name="answer" rows="3" maxlength="5000" required>${e(draftCache.get(q.id) ?? q.suggestion)}</textarea><button class="primary-button">Send & save to notes</button></form></article>`).join('') : '<div class="workspace-empty">You’re all caught up. New questions will appear here.</div>'}`;
    bindBackground(panel,workspace);
  }
}

function openWorkspaceDialog(mode) {
  QuiblyInvites.stopCamera();
  if(guest && mode!=='join')return;
  workspaceMode = mode;
  document.querySelector('#workspace-form').reset();
  document.querySelector('#workspace-error').textContent = '';
  document.querySelector('#workspace-dialog-title').textContent = mode === 'create' ? 'Create an event workspace' : 'Join an event workspace';
  document.querySelector('#submit-workspace').textContent = mode === 'create' ? 'Create workspace' : 'Join workspace';
  document.querySelector('#create-fields').hidden = mode !== 'create';
  document.querySelector('#join-fields').hidden = mode !== 'join';
  document.querySelector('#event-name').required = mode === 'create';
  document.querySelector('#invite-code').required = mode === 'join';
  QuiblyInvites.setMethod('code');
  document.querySelector('#submit-workspace').hidden = false;
  document.querySelector('#invite-code').required = mode === 'join';
  const dialog = document.querySelector('#workspace-dialog');
  if (!dialog.open) dialog.showModal();
}

document.querySelector('#workspace-home').addEventListener('click', () => {selectedId = null; renderWorkspaces();});
document.querySelector('#cancel-workspace').addEventListener('click', () => document.querySelector('#workspace-dialog').close());
document.querySelector('#workspace-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = document.querySelector('#submit-workspace'); button.disabled = true;
  try {
    const data = await workspaceAPI(workspaceMode, {name: document.querySelector('#event-name').value, description: document.querySelector('#event-description').value, code: document.querySelector('#invite-code').value});
    selectedId = data.workspace.id; activeTab = data.workspace.isOwner ? 'inbox' : 'chat';
    document.querySelector('#workspace-dialog').close();
    await loadWorkspaces(); renderWorkspaces();
  } catch (error) { document.querySelector('#workspace-error').textContent = error.message; }
  finally { button.disabled = false; }
});
document.querySelector('#app-shell').addEventListener('click', event => {
  const target = event.target.closest('button'); if (!target) return;
  if (target.dataset.pin) {
    const pins = pinnedIds();
    const id = target.dataset.pin;
    if (!workspaces.some(w => w.id === id)) return;
    const next = pins.includes(id) ? pins.filter(value => value !== id) : [...pins, id];
    try {
      pinStorage.setItem(`quiblyPins:${email}`, JSON.stringify(next));
      renderWorkspaces();
    } catch { showToast('Could not save pins. Check your browser storage settings.'); }
  }
  if (target.dataset.share) {
    const workspace = workspaces.find(w => w.id === target.dataset.share && canHost(w));
    if (workspace) QuiblyInvites.showShare(workspace);
  }
  if (target.dataset.dialog) openWorkspaceDialog(target.dataset.dialog);
  if (target.dataset.open) { selectedId = target.dataset.open; activeTab = canHost(workspaces.find(w => w.id === selectedId)) ? 'inbox' : 'chat'; renderWorkspaces(); }
  if (target.dataset.tab) { activeTab = target.dataset.tab; renderWorkspaces(); }

});
content.addEventListener('input', event => {
  const questionId = event.target.closest('[data-answer]')?.dataset.answer;
  if (questionId) draftCache.set(questionId, event.target.value);
  if (event.target.id === 'chat-question') draftCache.set(`ask-${selectedId}`, event.target.value);
});
content.addEventListener('submit', async event => {
  event.preventDefault();
  if(event.target.id==='notes-form')return saveNotes(event.target);
  const form = event.target; const button = form.querySelector('button'); button.disabled = true;
  const questionId = form.dataset.answer;
  try {
    await workspaceAPI(questionId ? 'answer' : 'ask', {workspaceId: selectedId, ...(questionId ? {questionId, answer: form.elements.answer.value} : {text: form.elements.text.value, language:replyLanguage})});
    if(!questionId&&form.isConnected){form.reset();form.elements.text.value='';form.elements.text.oninput()}
    draftCache.delete(questionId || `ask-${selectedId}`);
    await loadWorkspaces(); renderWorkspaces();
    if(questionId)showToast('Reply sent and saved to Event notes');
  } catch (error) { showToast(error.message); }
  finally { button.disabled = false; }
});
function openPendingInvite() {
  const code = QuiblyInvites.takeInvite();
  if (code) {
    openWorkspaceDialog('join');
    document.querySelector('#invite-code').value = code;
  }
}
QuiblyInvites.init(code => {
  QuiblyInvites.setMethod('code');
  document.querySelector('#invite-code').value = code;
  document.querySelector('#workspace-error').textContent = 'Invite found. Select Join workspace to continue.';
  document.querySelector('#submit-workspace').focus();
});
window.addEventListener('quibly:invite', openPendingInvite);

const hosts=new Map(), drafts=new Map();
const localAI='http://127.0.0.1:11435/api/';
let processing=false;
function report(id,message){
 const host=hosts.get(id);
 if(host)host.message=message;
 if(selectedId===id && activeTab==='knowledge'){
  const status=document.querySelector('#ai-status');
  if(status)status.textContent=message;
 }
}
function localHost(model){
 return {endpoint:localAI,states:new Map(),done:new Set(),model,controller:new AbortController(),message:'Browser only · '+model};
}
function preference(id){return 'quiblyBrowserModel:'+email+':'+id}
function stopBrowser(id){
 hosts.get(id)?.controller.abort();
 hosts.delete(id);
 localStorage.removeItem(preference(id));
}
const pairing=new Map();
const tried=new Set();
const browserOnlyKey=id=>preference(id)+':foregroundOnly';
function backgroundUI(w){
 if(w.device?.online)return `<h3>Background replies · Connected</h3>
 <p class="subtitle">${e(w.device.model)} is running on the paired computer. You can close Quibly. Keep the computer awake and online.</p>
 <button id="unpair" class="secondary-button">Disconnect background host</button>`;
 if(w.device)return `<h3>Waiting for the background host</h3>
 <p class="subtitle">The Site hasn’t heard from the paired computer yet. Allow a few seconds. If it stays offline, check the helper on that computer or disconnect and pair again.</p>
 <button id="unpair" class="secondary-button">Disconnect background host</button>`;
 return `<h3>${hosts.has(w.id)?'Browser only · Background replies are off':'Background replies are off'}</h3>
 <p class="subtitle">${hosts.has(w.id)?'This tab can pause when you switch away. ':''}Connect the Mac running Ollama so it can read event notes and answer pending questions even when Quibly is closed.</p>
 <div class="workspace-actions"><button class="primary-button" id="background-connect">Enable background replies</button>
 <select hidden aria-label="Background model" id="background-model"></select><button hidden class="primary-button" id="background-enable">Use this model</button></div>`;
}
async function helper(path,body={}){
 const res=await fetch('http://127.0.0.1:11436/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
 const result=await res.json();
 if(!res.ok)throw Error(result.error||'Could not connect to the helper.');
 return result;
}
function showPairing(id,message,busy){
 pairing.set(id,{message,busy});
 if(selectedId!==id)return;
 const status=content.querySelector('#background-status');
 if(status)status.textContent=message;
 for(const button of content.querySelectorAll('#background-connect,#background-enable'))button.disabled=busy;
}
async function connectBackground(w,model){
 if(pairing.get(w.id)?.busy||w.device)return;
 if(!w.notes||drafts.has(w.id))return showPairing(w.id,'Save your event notes in Knowledge first.',false);
 showPairing(w.id,'Checking the Mac helper and Ollama…',true);
 try{
  const {models}=await helper('models');
  if(!models.length)throw Error('No installed models found. Pull a local model in Ollama first.');
  if(!models.includes(model)){
   if(models.length===1&&!model)model=models[0];
   else{
    if(selectedId===w.id){
     const select=content.querySelector('#background-model');
     if(select){
      select.replaceChildren(...models.map(name=>new Option(name,name)));
      select.hidden=content.querySelector('#background-enable').hidden=false;
      content.querySelector('#background-connect').hidden=true;
     }
    }
    return showPairing(w.id,'Choose the model to run in the background.',false);
   }
  }
  const {digest}=await helper('pair',{model});
  await workspaceAPI('pair',{workspaceId:w.id,model,digest});
  stopBrowser(w.id);
  showPairing(w.id,'Paired. Waiting for the first background check…',true);
  await loadWorkspaces();
 }catch(error){
  const network=error instanceof TypeError||error.name==='TimeoutError';
  showPairing(w.id,network?'Could not reach the helper. Open Quibly on the Mac with Ollama, allow local network access in browser site settings, then try again.':error.message,false);
 }
}
function bindBackground(panel,w){
 const status=panel.querySelector('#background-status');
 if(w.device){
  pairing.delete(w.id);
  panel.querySelector('#unpair').onclick=async()=>{
   try{
    tried.add(w.id);
    stopBrowser(w.id);
    await workspaceAPI('unpair',{workspaceId:w.id});
    await loadWorkspaces();
   }catch(error){status.textContent=error.message}
  };
  return;
 }
 const saved=pairing.get(w.id);
 if(saved)showPairing(w.id,saved.message,saved.busy);
 panel.querySelector('#background-connect').onclick=()=>connectBackground(w);
 panel.querySelector('#background-enable').onclick=()=>connectBackground(w,panel.querySelector('#background-model').value);
}
function renderKnowledge(panel,w){
 const host=hosts.get(w.id);
 const draft=drafts.get(w.id);
 panel.innerHTML=`<h2>Event knowledge</h2>
 <p class="subtitle">Add information for your local AI to use when answering questions. Only include material you’re willing to share with attendees.</p>
 <div class="knowledge-options">${[['text','Paste text','Schedules, policies, or copied notes'],['link','Links','Several public URLs at once'],['image','Images','Read text from photos and screenshots'],['document','Documents','PDF, Word, or text files']].map(([key,title,copy])=>`<button type="button" data-import-kind="${key}"><strong>${title}</strong><span>${copy}</span></button>`).join('')}</div>
 <form id="notes-form" data-room="${e(w.id)}" data-revision="${draft?.revision??w.revision}">
 <label class="field-label" for="notes">Event notes</label>
 <textarea id="notes" rows="8" placeholder="Schedules, venue details, policies and contact information…">${e(draft?.text??w.notes)}</textarea>
 <div class="form-bottom"><small id="size"></small><button class="primary-button">Save notes</button></div>
 <p id="import-status" role="status"></p></form>
 <section class="local-host"><h2>Local Ollama</h2>
 <div class="background-host">${backgroundUI(w)}<p id="background-status" role="status"></p></div>
 <div ${w.device?'hidden':''}>
 <details><summary>Install the background helper on another Mac</summary><p>Install Ollama and Node.js 22 or newer, then run the installer once in Terminal.</p><a href="/Install-Quibly.command" download>Download Mac installer</a><pre>bash ~/Downloads/Install-Quibly.command</pre></details>
 <details ${host?'open':''}><summary>Browser only · pauses when this tab is inactive</summary>
 <p class="subtitle">Use this option only while keeping Quibly active. Supported replies post automatically. Other questions stay in your inbox.</p>
 <details><summary>Set up browser-only replies</summary>
 <p>Install Ollama and pull a local model. Start a separate local server for Quibly and keep its terminal open. Use a browser that permits local network access.</p>
 <pre>ollama pull qwen2.5:1.5b</pre>
 macOS / Linux · <a href="/Quibly-Ollama.command" download>Download launcher</a> or run<pre>OLLAMA_NO_CLOUD=1 OLLAMA_HOST=127.0.0.1:11435 OLLAMA_ORIGINS="${e(location.origin)}" ollama serve</pre>
 Windows PowerShell<pre>$env:OLLAMA_HOST="127.0.0.1:11435"
$env:OLLAMA_NO_CLOUD="1"
$env:OLLAMA_ORIGINS="${e(location.origin)}"
ollama serve</pre></details>
 <div class="workspace-actions"><button class="secondary-button" id="connect">Find local models</button>
 <select aria-label="Local model" id="model" hidden></select>
 <button class="primary-button" id="enable" hidden>Start browser-only replies</button>
 <button class="secondary-button" id="disable" ${host?'':'hidden'}>Stop browser-only replies</button></div>
 <p role="status" id="ai-status">${e(host?.message||'Off on this device')}</p></details></div></section>`;
 bindBackground(panel,w);
 const form=panel.querySelector('form'),notes=form.querySelector('#notes');
 const count=()=>form.querySelector('#size').textContent=new TextEncoder().encode(notes.value).length+' / '+Math.max(12000,new TextEncoder().encode(w.notes).length).toLocaleString()+' bytes';
 count();
 notes.oninput=()=>{form.querySelector('#import-status').textContent='Unsaved changes';drafts.set(w.id,{text:notes.value,revision:Number(form.dataset.revision)});count()};
 panel.querySelectorAll('[data-import-kind]').forEach(button=>{
  button.onclick=()=>QuiblyKnowledge.open(w,button.dataset.importKind);
 });
 if(draft)form.querySelector('#import-status').textContent='Unsaved notes. Review the text and save to use it for answers.';
 const select=panel.querySelector('#model'),enable=panel.querySelector('#enable');
 panel.querySelector('#connect').onclick=async()=>{
  try{
   const res=await fetch(localAI+'tags',{signal:AbortSignal.timeout(6000)});
   if(!res.ok)throw Error();
   const models=(await res.json()).models.filter(m=>!m.remote_host&&!m.name.includes('cloud'));
   if(!models.length)return report(w.id,'No local models found. Pull a model first.');
   select.replaceChildren(...models.map(m=>new Option(m.name,m.name)));
   select.hidden=enable.hidden=false;
   report(w.id,'Choose the local model to use for this workspace.');
  }catch{report(w.id,'Cannot reach Ollama. Check the setup steps and browser permission for local network access.')}
 };
 enable.onclick=()=>{
  if(!w.notes||drafts.has(w.id))return report(w.id,'Save your event notes first.');
  hosts.get(w.id)?.controller.abort();
  localStorage.setItem(browserOnlyKey(w.id),'yes');
  localStorage.setItem(preference(w.id),select.value);
  hosts.set(w.id,localHost(select.value));
  renderWorkspaces();void processQueue();
 };
 panel.querySelector('#disable').onclick=()=>{
  stopBrowser(w.id);renderWorkspaces();
 };
}
async function saveNotes(form){
 const id=form.dataset.room;
 try{
  await workspaceAPI('notes',{workspaceId:id,notes:form.querySelector('#notes').value,revision:Number(form.dataset.revision)});
  drafts.delete(id);await loadWorkspaces();showToast('Notes saved');
 }catch(err){form.querySelector('#import-status').textContent=err.message}
}
function questionStatus(w,q){
 if(w.device){
  if(q.reviewed)return 'Needs your reply · No explicit answer found';
  if(!w.notes)return 'Waiting for event notes';
  return w.device.online?'Queued for background review':'Waiting for the background host';
 }
 const host=hosts.get(w.id);
 if(!host)return 'Automatic answers are off';
 if(!w.notes)return 'Waiting for event notes';
 return host.states.get(w.revision+'/'+q.id)||'Queued for automatic review';
}
function setQuestionState(w,q,host,message){
 host.states.set(w.revision+'/'+q.id,message);
 if(selectedId===w.id&&activeTab==='inbox'){
  const status=document.getElementById('state-'+q.id);
  if(status)status.textContent=message;
 }
}
async function processQueue(){
 if(processing)return;
 processing=true;
 try{
  for(const w of workspaces){
   const host=hosts.get(w.id);
   if(!host||!w.isOwner||!w.notes||host.retry>Date.now())continue;
   for(const q of w.questions){
    const key=w.revision+'/'+q.id;
    if(q.answer||host.done.has(key))continue;
    setQuestionState(w,q,host,'Checking event notes…');
    report(w.id,'Checking notes with '+host.model+'…');
    try{
     const answer=savedAnswer(w,q)||await askLocal(host,w.notes,q.text);
     if(host!==hosts.get(w.id)||workspaces.find(item=>item.id===w.id)?.revision!==w.revision)return;
     if(answer){
      setQuestionState(w,q,host,'Preparing reply in '+(languages[q.language]?.[1]||'English')+'…');
      const translation=await translateAnswer(host,answer,q.language).catch(()=>null);
      if(host!==hosts.get(w.id))return;
      await workspaceAPI('answer',{workspaceId:w.id,revision:w.revision,questionId:q.id,answer,translation,ai:true});
     }
     host.done.add(key);
     setQuestionState(w,q,host,answer?'Answered automatically':'Needs your reply · No explicit answer found');
     const unresolved=w.questions.filter(item=>!item.answer&&host.done.has(w.revision+'/'+item.id)&&host.states.get(w.revision+'/'+item.id)?.startsWith('Needs')).length;
     report(w.id,'Browser only · '+host.model+(unresolved?' · Needs your reply: '+unresolved:''));
     if(answer)await loadWorkspaces();
    }catch{
     if(host===hosts.get(w.id)){
      host.retry=Date.now()+30000;
      setQuestionState(w,q,host,'Automatic check failed · Retrying in 30 seconds');
      report(w.id,'Could not check or post an answer. Retrying in 30 seconds.');
     }
    }
    return;
   }
  }
 }finally{processing=false}
}
if(guest)renderWorkspaces();
openPendingInvite();
loadWorkspaces();

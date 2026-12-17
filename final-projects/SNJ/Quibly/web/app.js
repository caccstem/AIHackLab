async function readAPIJSON(response) {
  const type = response.headers.get('content-type') || '';
  if (!type.includes('application/json')) {
    throw new Error(cloud ? 'The server returned an unexpected page. Check your Supabase project URL.' : 'The workspace server is unavailable. For local use, restart python3 server.py and open http://127.0.0.1:8766. For a hosted website, configure Supabase in supabase-config.js.');
  }
  return response.json();
}

let authMode = 'login';
const toast = document.querySelector('#toast');
const authScreen = document.querySelector('#auth-screen');
const appShell = document.querySelector('#app-shell');
const cloud = Boolean(window.QUIBLY_SUPABASE?.url && window.QUIBLY_SUPABASE?.anonKey);
const sb = window.QUIBLY_SUPABASE || {};

async function supabase(path, options = {}) {
  await refreshCloudSession();
  const token = localStorage.getItem('quiblyToken') || sb.anonKey;
  const response = await fetch(`${sb.url}/rest/v1/${path}`, { ...options, headers: { apikey: sb.anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(options.headers || {}) } });
  if (!response.ok) throw new Error((await readAPIJSON(response)).message || 'Supabase request failed');
  return response.status === 204 ? null : readAPIJSON(response);
}

function setSession(data) {
  localStorage.setItem('quiblyToken', data.access_token);
  if (data.refresh_token) localStorage.setItem('quiblyRefreshToken', data.refresh_token);
  if (data.expires_in) localStorage.setItem('quiblyExpiresAt', String(Date.now() + data.expires_in * 1000));
  localStorage.setItem('quiblyEmail', data.user.email);
}

function currentUserId() {
  const payload = localStorage.getItem('quiblyToken').split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, '='))).sub;
}

async function refreshCloudSession() {
  if (!cloud) return;
  const expiry = Number(localStorage.getItem('quiblyExpiresAt') || 0);
  if (!localStorage.getItem('quiblyRefreshToken') || Date.now() < expiry - 60000) return;
  const response = await fetch(`${sb.url}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: sb.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: localStorage.getItem('quiblyRefreshToken') }) });
  const data = await readAPIJSON(response);
  if (!response.ok) { localStorage.removeItem('quiblyToken'); localStorage.removeItem('quiblyRefreshToken'); throw new Error('Your session expired. Please sign in again.'); }
  setSession(data);
}

function consumeOAuthHash() {
  if (!cloud || !location.hash.includes('access_token=')) return;
  const values = new URLSearchParams(location.hash.slice(1));
  const token = values.get('access_token');
  const email = values.get('user') ? JSON.parse(values.get('user')).email : '';
  if (token) {
    localStorage.setItem('quiblyToken', token);
    if (values.get('refresh_token')) localStorage.setItem('quiblyRefreshToken', values.get('refresh_token'));
    if (values.get('expires_in')) localStorage.setItem('quiblyExpiresAt', String(Date.now() + Number(values.get('expires_in')) * 1000));
    localStorage.setItem('quiblyEmail', email);
    history.replaceState(null, '', location.pathname + location.search);
  }
}

function authHeaders(extra = {}) {
  return { ...extra, Authorization: `Bearer ${localStorage.getItem('quiblyToken') || ''}` };
}

function showAuth(message = '') {
  workspaces = [];
  selectedId = null;
  document.querySelector('#sidebar-workspaces').replaceChildren();
  content.innerHTML = '';
  draftCache.clear();
  appShell.hidden = true;
  authScreen.hidden = false;
  document.querySelector('#auth-error').textContent = message;
}

function showApp(email) {
  authScreen.hidden = true;
  appShell.hidden = false;
  document.querySelector('#account-name').textContent = email;
  document.querySelector('#account-avatar').textContent = email[0].toUpperCase();
  document.querySelector('#tab-account').textContent = email;
  openPendingInvite();
  loadWorkspaces();
}

function setAuthMode(mode) {
  authMode = mode;
  const signup = mode === 'register';
  document.querySelector('#auth-title').textContent = signup ? 'Create your account' : 'Welcome back';
  document.querySelector('#auth-copy').textContent = signup ? 'Create or join an event workspace.' : 'Sign in to your event workspaces.';
  document.querySelector('#auth-submit').textContent = signup ? 'Create account' : 'Sign in';
  document.querySelector('#auth-toggle-prompt').textContent = signup ? 'Already have an account?' : 'New to Quibly?';
  document.querySelector('#auth-toggle').textContent = signup ? 'Sign in' : 'Create an account';
  document.querySelector('#auth-password').setAttribute('autocomplete', signup ? 'new-password' : 'current-password');
  document.querySelector('#auth-password').setAttribute('minlength', signup ? '10' : '1');
  const confirmation = document.querySelector('#confirm-password-field');
  const confirmationInput = document.querySelector('#confirm-password');
  confirmation.hidden = !signup;
  confirmationInput.required = signup;
  confirmationInput.value = '';
  document.querySelector('#auth-password').type = 'password';
  confirmationInput.type = 'password';
  document.querySelector('#password-toggle').textContent = 'Show';
  document.querySelector('#password-toggle').setAttribute('aria-pressed', 'false');
  document.querySelector('#auth-error').textContent = '';
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2200);
}

document.querySelector('#auth-toggle').addEventListener('click', () => setAuthMode(authMode === 'login' ? 'register' : 'login'));
document.querySelector('#password-toggle').addEventListener('click', () => {
  const password = document.querySelector('#auth-password');
  const confirmation = document.querySelector('#confirm-password');
  const reveal = password.type === 'password';
  password.type = reveal ? 'text' : 'password';
  confirmation.type = reveal ? 'text' : 'password';
  document.querySelector('#password-toggle').textContent = reveal ? 'Hide' : 'Show';
  document.querySelector('#password-toggle').setAttribute('aria-pressed', String(reveal));
});
document.querySelector('#auth-form').addEventListener('submit', async event => {
  event.preventDefault();
  const email = document.querySelector('#auth-email').value.trim().toLowerCase();
  const password = document.querySelector('#auth-password').value;
  if (authMode === 'register' && password !== document.querySelector('#confirm-password').value) {
    document.querySelector('#auth-error').textContent = 'The passwords do not match.';
    return;
  }
  const button = document.querySelector('#auth-submit');
  button.disabled = true;
  button.textContent = authMode === 'register' ? 'Creating account…' : 'Signing in…';
  document.querySelector('#auth-error').textContent = '';
  try {
    let data;
    if (cloud) {
      const response = await fetch(`${sb.url}/auth/v1/${authMode === 'register' ? `signup?redirect_to=${encodeURIComponent(new URL('./', location.href).href)}` : 'token?grant_type=password'}`, { method: 'POST', headers: { apikey: sb.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      data = await readAPIJSON(response);
      if (!response.ok) throw new Error(data.msg || data.message || data.error_description || 'Could not sign in');
      if (authMode === 'register' && !data.access_token) { document.querySelector('#auth-error').textContent = 'Check your inbox and confirm your email, then sign in.'; return; }
      setSession(data);
    } else {
      const response = await fetch(`/api/auth/${authMode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      data = await readAPIJSON(response);
      if (!response.ok) throw new Error(data.error || 'Could not sign in');
      localStorage.setItem('quiblyToken', data.token); localStorage.setItem('quiblyEmail', data.user.email);
    }
    document.querySelector('#auth-password').value = '';
    showApp(data.user.email);
  } catch (error) {
    document.querySelector('#auth-error').textContent = error.message || 'Could not connect to the server.';
  } finally {
    button.disabled = false;
    button.textContent = authMode === 'register' ? 'Create account' : 'Sign in';
  }
});

document.querySelector('#logout').addEventListener('click', async () => {
  try { if (cloud) await fetch(`${sb.url}/auth/v1/logout`, { method: 'POST', headers: { apikey: sb.anonKey, Authorization: `Bearer ${localStorage.getItem('quiblyToken')}` } }); else await fetch('/api/auth/logout', { method: 'POST', headers: authHeaders() }); } catch { /* Local sign-out still works offline. */ }
  localStorage.removeItem('quiblyToken');
  localStorage.removeItem('quiblyRefreshToken');
  localStorage.removeItem('quiblyExpiresAt');
  localStorage.removeItem('quiblyEmail');
  showAuth();
});

async function initialize() {
  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (!cloud && !localHost) {
    showAuth('Website setup is incomplete: add the Supabase project URL and public key to supabase-config.js.');
    document.querySelector('#auth-submit').disabled = true;
    document.querySelector('#auth-toggle').disabled = true;
    return;
  }
  consumeOAuthHash();
  document.querySelector('#google-signin').hidden = !(cloud && sb.googleEnabled);
  document.querySelector('#auth-divider').hidden = !(cloud && sb.googleEnabled);
  document.querySelector('#local-note').textContent = cloud ? 'Your event workspaces sync across devices.' : 'Sign in to create or join an event workspace.';
  document.querySelector('#google-signin').addEventListener('click', () => { location.href = `${sb.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(new URL('./', location.href).href)}`; });
  setAuthMode('login');
  const token = localStorage.getItem('quiblyToken');
  if (!token) return showAuth();
  let response;
  try {
    if (cloud) {
      await refreshCloudSession();
      const freshToken = localStorage.getItem('quiblyToken');
      const userResponse = await fetch(`${sb.url}/auth/v1/user`, { headers: { apikey: sb.anonKey, Authorization: `Bearer ${freshToken}` } });
      if (!userResponse.ok) { localStorage.removeItem('quiblyToken'); return showAuth('Your session expired. Please sign in again.'); }
      const user = await readAPIJSON(userResponse); return showApp(user.email);
    }
    response = await fetch('/api/auth/me', { headers: authHeaders(), cache: 'no-store' });
  } catch {
    return showAuth('Could not reach Quibly. Start the local server and open http://127.0.0.1:8766.');
  }
  if (response.status === 401) {
    localStorage.removeItem('quiblyToken');
    localStorage.removeItem('quiblyEmail');
    return showAuth('Your session expired. Please sign in again.');
  }
  if (!response.ok) return showAuth('Could not load your account. Please try again.');
  try {
    const data = await readAPIJSON(response);
    showApp(data.user.email);
  } catch (error) { showAuth(error.message); }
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

async function workspaceAPI(action, payload) {
  if (cloud) {
    try {
      return await supabase('rpc/quibly_workspaces', {method: 'POST', body: JSON.stringify({p_action: action, p_payload: payload || {}})});
    } catch (error) {
      if (/quibly_workspaces|schema cache/i.test(error.message)) throw new Error('Workspace database setup is missing. Run supabase/workspaces.sql in your Supabase SQL Editor.');
      throw error;
    }
  }
  const response = await fetch(action === 'list' ? '/api/workspaces' : `/api/workspaces/${action}`, {
    method: action === 'list' ? 'GET' : 'POST', headers: authHeaders({'Content-Type': 'application/json'}),
    ...(action === 'list' ? {cache: 'no-store'} : {body: JSON.stringify(payload)})
  });
  const data = await readAPIJSON(response);
  if (response.status === 401) { showAuth('Please sign in again.'); throw new Error('Sign in required'); }
  if (!response.ok) throw new Error(data.error || 'Could not update workspace.');
  return data;
}

async function loadWorkspaces() {
  if (!localStorage.getItem('quiblyToken') || authScreen.hidden === false || loadingWorkspaces) return;
  loadingWorkspaces = true;
  try {
    const sessionToken = localStorage.getItem('quiblyToken');
    const data = await workspaceAPI('list');
    if (authScreen.hidden === false || sessionToken !== localStorage.getItem('quiblyToken')) return;
    const changed = JSON.stringify(workspaces) !== JSON.stringify(data.workspaces);
    workspaces = data.workspaces;
    document.querySelector('#sync-label').textContent = 'Up to date';
    if (changed || !content.innerHTML) renderWorkspaces();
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
    const value = JSON.parse(localStorage.getItem(`quiblyPins:${localStorage.getItem('quiblyEmail')}`) || '[]');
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
  ].map(([key, title]) => key === 'pinned' && !groups[key].length ? '' : `<section class="sidebar-group" data-group="${key}"><h2 class="sidebar-group-title">${title}</h2>${groups[key].length ? groups[key].map(w => `<div class="sidebar-workspace ${w.id === selectedId ? 'is-current' : ''}"><button type="button" class="sidebar-workspace-open" data-open="${e(w.id)}" ${w.id === selectedId ? 'aria-current="page"' : ''} title="${e(w.name)}">${e(w.name)}</button><div class="sidebar-workspace-actions">${workspaceActions(w)}</div></div>`).join('') : '<p class="sidebar-empty">No workspaces yet</p>'}</section>`).join('');
}
function workspaceCards(items, owned) {
  if (!items.length) return `<div class="workspace-empty">${owned ? 'Create a workspace for your next event, or open a pinned event above.' : 'Join an event to ask questions, or open a pinned event above.'}</div>`;
  return `<div class="workspace-grid">${items.map(w => `<article class="workspace-card"><button type="button" class="workspace-card-open" data-open="${e(w.id)}"><span class="event-icon">▦</span><h3>${e(w.name)}</h3><p>${e(w.description || 'Your event’s questions and answers, together.')}</p></button><div class="workspace-meta"><span>${w.memberCount} members · ${w.faqs.length} FAQs</span><div class="card-workspace-actions">${workspaceActions(w)}</div></div></article>`).join('')}</div>`;
}

function renderWorkspaces() {
  const workspace = workspaces.find(w => w.id === selectedId);
  renderSidebar();
  const groups = workspaceGroups();
  document.querySelector('#breadcrumb-current').textContent = workspace?.name || 'Workspaces';
  if (!workspace) {
    content.innerHTML = `<section class="page-heading"><div><div class="eyebrow">MAKE ROOM FOR YOUR EVENT</div><h1>Your workspaces</h1><p class="subtitle">Bring people together. Answer once, help everyone.</p></div><div class="workspace-actions"><button class="secondary-button" data-dialog="join">Join</button><button class="primary-button" data-dialog="create">＋ Create workspace</button></div></section>${groups.pinned.length ? `<section class="workspace-section" data-home-group="pinned"><h2>Pinned</h2><p class="subtitle">Your favorites, in the order you pinned them.</p>${workspaceCards(groups.pinned, false)}</section>` : ''}<section class="workspace-section"><h2>Hosting</h2><p class="subtitle">Events you create.</p>${workspaceCards(groups.owned, true)}</section><section class="workspace-section"><h2>Joined Workspaces</h2><p class="subtitle">Events you’re part of.</p>${workspaceCards(groups.joined, false)}</section>`;
    return;
  }
  if (!workspace.isOwner && activeTab === 'inbox') activeTab = 'chat';
  const pending = workspace.questions.filter(q => !q.answer);
  content.innerHTML = `<section class="page-heading"><div><div class="eyebrow">${workspace.isOwner ? 'YOUR EVENT' : 'EVENT WORKSPACE'}</div><h1>${e(workspace.name)}</h1><p class="subtitle">${e(workspace.description)}</p></div>${workspace.isOwner ? `<div class="invite-box">Invite code <strong>${e(workspace.code)}</strong><small>Share this code with attendees</small><button type="button" class="secondary-button share-invite" data-share="${e(workspace.id)}">Show QR code</button></div>` : ''}</section><div class="workspace-tabs" role="tablist" aria-label="Workspace tabs">${[['chat','Chat'],['faq','FAQ'],...(workspace.isOwner ? [['inbox',`Owner inbox (${pending.length})`]] : [])].map(([key,label]) => `<button role="tab" aria-selected="${activeTab === key}" data-tab="${key}" class="${activeTab === key ? 'selected' : ''}">${e(label)}</button>`).join('')}</div><section class="event-panel" id="event-panel"></section>`;
  const panel = document.querySelector('#event-panel');
  if (activeTab === 'faq') {
    panel.innerHTML = `<h2>Frequently asked questions</h2><p class="subtitle">Approved answers appear here after 8 matching questions from at least 2 people.</p>${workspace.faqs.length ? workspace.faqs.map(f => `<article class="faq-item"><span class="status-pill">Asked ${f.count} times</span><h3>${e(f.question)}</h3><p class="message-text">${e(f.answer)}</p></article>`).join('') : '<div class="workspace-empty">No FAQs yet. Ask a question in Chat to get started.</div>'}`;
  } else if (activeTab === 'inbox') {
    panel.innerHTML = `<h2>Review & reply</h2><p class="subtitle">Approve each reply before it reaches the attendee. Your answers become saved suggestions for this event.</p>${pending.length ? pending.map(q => `<article class="question-item"><small>${e(q.author)} · ${e(new Date(q.createdAt).toLocaleString())}</small><h3>${e(q.text)}</h3><form data-answer="${e(q.id)}"><label class="field-label" for="draft-${e(q.id)}">${q.suggestion ? 'Suggested draft from a saved answer' : 'Write your first answer'}</label><textarea id="draft-${e(q.id)}" name="answer" rows="3" maxlength="5000" required>${e(draftCache.get(q.id) ?? q.suggestion)}</textarea><button class="primary-button">Approve & send</button></form></article>`).join('') : '<div class="workspace-empty">You’re all caught up. New questions will appear here.</div>'}`;
  } else {
    const mine = workspace.questions.filter(q => q.author === localStorage.getItem('quiblyEmail'));
    panel.innerHTML = `<h2>Chat with the event team</h2><p class="subtitle">Your questions and replies are private to you and the event owner. Common answers are shared in FAQ.</p><div class="chat-history">${mine.length ? mine.map(q => `<article class="chat-thread"><div class="chat-question"><small>You · ${e(new Date(q.createdAt).toLocaleString())}</small><p class="message-text">${e(q.text)}</p></div><div class="chat-answer"><small>Event team</small><p class="message-text">${e(q.answer || 'Waiting for the event owner to review and reply…')}</p></div></article>`).join('') : '<div class="workspace-empty">Ask about schedules, location, tickets, or anything else about this event.</div>'}</div><form id="ask-form" class="ask-form"><label class="field-label" for="chat-question">Your question</label><textarea id="chat-question" name="text" rows="2" maxlength="500" placeholder="Ask a question about this event…" required>${e(draftCache.get(`ask-${workspace.id}`) || '')}</textarea><button class="primary-button">Send question →</button></form>`;
  }
}

function openWorkspaceDialog(mode) {
  QuiblyInvites.stopCamera();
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
      localStorage.setItem(`quiblyPins:${localStorage.getItem('quiblyEmail')}`, JSON.stringify(next));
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
  const form = event.target; const button = form.querySelector('button'); button.disabled = true;
  const questionId = form.dataset.answer;
  try {
    await workspaceAPI(questionId ? 'answer' : 'ask', {workspaceId: selectedId, ...(questionId ? {questionId, answer: form.elements.answer.value} : {text: form.elements.text.value})});
    draftCache.delete(questionId || `ask-${selectedId}`);
    await loadWorkspaces(); renderWorkspaces();
    showToast(questionId ? 'Reply sent and saved for this event' : 'Question sent to the event owner');
  } catch (error) { showToast(error.message); }
  finally { button.disabled = false; }
});
function openPendingInvite() {
  if (!authScreen.hidden) return;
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
initialize();

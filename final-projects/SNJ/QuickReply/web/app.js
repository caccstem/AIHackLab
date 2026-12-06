async function readAPIJSON(response) {
  const type = response.headers.get('content-type') || '';
  if (!type.includes('application/json')) {
    throw new Error('QuickReply received a web page instead of API data. Stop the old Python server with Ctrl+C, run python3 server.py from the SNJ/QuickReply folder, and open http://127.0.0.1:8766 (not Live Server).');
  }
  return response.json();
}

let authMode = 'login';
const toast = document.querySelector('#toast');
const authScreen = document.querySelector('#auth-screen');
const appShell = document.querySelector('#app-shell');
const cloud = Boolean(window.QUICKREPLY_SUPABASE?.url && window.QUICKREPLY_SUPABASE?.anonKey);
const sb = window.QUICKREPLY_SUPABASE || {};

async function supabase(path, options = {}) {
  await refreshCloudSession();
  const token = localStorage.getItem('quickreplyToken') || sb.anonKey;
  const response = await fetch(`${sb.url}/rest/v1/${path}`, { ...options, headers: { apikey: sb.anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(options.headers || {}) } });
  if (!response.ok) throw new Error((await readAPIJSON(response)).message || 'Supabase request failed');
  return response.status === 204 ? null : readAPIJSON(response);
}

function setSession(data) {
  localStorage.setItem('quickreplyToken', data.access_token);
  if (data.refresh_token) localStorage.setItem('quickreplyRefreshToken', data.refresh_token);
  if (data.expires_in) localStorage.setItem('quickreplyExpiresAt', String(Date.now() + data.expires_in * 1000));
  localStorage.setItem('quickreplyEmail', data.user.email);
}

function currentUserId() {
  const payload = localStorage.getItem('quickreplyToken').split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, '='))).sub;
}

async function refreshCloudSession() {
  if (!cloud) return;
  const expiry = Number(localStorage.getItem('quickreplyExpiresAt') || 0);
  if (!localStorage.getItem('quickreplyRefreshToken') || Date.now() < expiry - 60000) return;
  const response = await fetch(`${sb.url}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: sb.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: localStorage.getItem('quickreplyRefreshToken') }) });
  const data = await readAPIJSON(response);
  if (!response.ok) { localStorage.removeItem('quickreplyToken'); localStorage.removeItem('quickreplyRefreshToken'); throw new Error('Your session expired. Please sign in again.'); }
  setSession(data);
}

function consumeOAuthHash() {
  if (!cloud || !location.hash.includes('access_token=')) return;
  const values = new URLSearchParams(location.hash.slice(1));
  const token = values.get('access_token');
  const email = values.get('user') ? JSON.parse(values.get('user')).email : '';
  if (token) {
    localStorage.setItem('quickreplyToken', token);
    if (values.get('refresh_token')) localStorage.setItem('quickreplyRefreshToken', values.get('refresh_token'));
    if (values.get('expires_in')) localStorage.setItem('quickreplyExpiresAt', String(Date.now() + Number(values.get('expires_in')) * 1000));
    localStorage.setItem('quickreplyEmail', email);
    history.replaceState(null, '', location.pathname + location.search);
  }
}

function authHeaders(extra = {}) {
  return { ...extra, Authorization: `Bearer ${localStorage.getItem('quickreplyToken') || ''}` };
}

function showAuth(message = '') {
  workspaces = [];
  selectedId = null;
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
  loadWorkspaces();
}

function setAuthMode(mode) {
  authMode = mode;
  const signup = mode === 'register';
  document.querySelector('#auth-title').textContent = signup ? 'Create your account' : 'Welcome back';
  document.querySelector('#auth-copy').textContent = signup ? 'Create or join an event workspace.' : 'Sign in to your event workspaces.';
  document.querySelector('#auth-submit').textContent = signup ? 'Create account' : 'Sign in';
  document.querySelector('#auth-toggle-prompt').textContent = signup ? 'Already have an account?' : 'New to QuickReply?';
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
      const response = await fetch(`${sb.url}/auth/v1/${authMode === 'register' ? 'signup' : 'token?grant_type=password'}`, { method: 'POST', headers: { apikey: sb.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, ...(authMode === 'register' ? { options: { emailRedirectTo: location.origin } } : {}) }) });
      data = await readAPIJSON(response);
      if (!response.ok) throw new Error(data.msg || data.message || data.error_description || 'Could not sign in');
      if (authMode === 'register' && !data.access_token) { document.querySelector('#auth-error').textContent = 'Check your Gmail inbox and confirm your email, then sign in.'; return; }
      setSession(data);
    } else {
      const response = await fetch(`/api/auth/${authMode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      data = await readAPIJSON(response);
      if (!response.ok) throw new Error(data.error || 'Could not sign in');
      localStorage.setItem('quickreplyToken', data.token); localStorage.setItem('quickreplyEmail', data.user.email);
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
  try { if (cloud) await fetch(`${sb.url}/auth/v1/logout`, { method: 'POST', headers: { apikey: sb.anonKey, Authorization: `Bearer ${localStorage.getItem('quickreplyToken')}` } }); else await fetch('/api/auth/logout', { method: 'POST', headers: authHeaders() }); } catch { /* Local sign-out still works offline. */ }
  localStorage.removeItem('quickreplyToken');
  localStorage.removeItem('quickreplyRefreshToken');
  localStorage.removeItem('quickreplyExpiresAt');
  localStorage.removeItem('quickreplyEmail');
  showAuth();
});

async function initialize() {
  consumeOAuthHash();
  document.querySelector('#google-signin').hidden = !cloud;
  document.querySelector('#auth-divider').hidden = !cloud;
  document.querySelector('#local-note').textContent = cloud ? 'Cloud event workspaces require the workspace migration; use local mode for now.' : 'Event workspaces run through the local QuickReply server.';
  document.querySelector('#google-signin').addEventListener('click', () => { location.href = `${sb.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(location.origin)}`; });
  setAuthMode('login');
  const token = localStorage.getItem('quickreplyToken');
  if (!token) return showAuth();
  let response;
  try {
    if (cloud) {
      await refreshCloudSession();
      const freshToken = localStorage.getItem('quickreplyToken');
      const userResponse = await fetch(`${sb.url}/auth/v1/user`, { headers: { apikey: sb.anonKey, Authorization: `Bearer ${freshToken}` } });
      if (!userResponse.ok) { localStorage.removeItem('quickreplyToken'); return showAuth('Your session expired. Please sign in again.'); }
      const user = await readAPIJSON(userResponse); return showApp(user.email);
    }
    response = await fetch('/api/auth/me', { headers: authHeaders(), cache: 'no-store' });
  } catch {
    return showAuth('Could not reach QuickReply. Start the local server and open http://127.0.0.1:8766.');
  }
  if (response.status === 401) {
    localStorage.removeItem('quickreplyToken');
    localStorage.removeItem('quickreplyEmail');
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
  if (cloud) throw new Error('Event workspaces currently require local mode. Clear the Supabase URL and key in supabase-config.js, then sign in to the local server.');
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
  if (!localStorage.getItem('quickreplyToken') || authScreen.hidden === false || loadingWorkspaces) return;
  loadingWorkspaces = true;
  try {
    const sessionToken = localStorage.getItem('quickreplyToken');
    const data = await workspaceAPI('list');
    if (authScreen.hidden === false || sessionToken !== localStorage.getItem('quickreplyToken')) return;
    const changed = JSON.stringify(workspaces) !== JSON.stringify(data.workspaces);
    workspaces = data.workspaces;
    document.querySelector('#sync-label').textContent = 'Up to date';
    if (changed || !content.innerHTML) renderWorkspaces();
  } catch (error) {
    document.querySelector('#sync-label').textContent = 'Connection unavailable';
    if (!content.innerHTML) content.innerHTML = `<div class="page-heading"><p role="alert">${e(error.message)}</p></div>`;
  } finally { loadingWorkspaces = false; }
}

function workspaceCards(items, owned) {
  if (!items.length) return `<div class="workspace-empty">${owned ? 'Create a workspace for your next event.' : 'Have an invite code? Join an event to ask questions.'}</div>`;
  return `<div class="workspace-grid">${items.map(w => `<button class="workspace-card" data-open="${e(w.id)}"><span class="event-icon">▦</span><h3>${e(w.name)}</h3><p>${e(w.description || 'Your event’s questions and answers, together.')}</p><span class="workspace-meta">${w.memberCount} members · ${w.faqs.length} FAQs <span>Open →</span></span></button>`).join('')}</div>`;
}

function renderWorkspaces() {
  const workspace = workspaces.find(w => w.id === selectedId);
  document.querySelector('#breadcrumb-current').textContent = workspace?.name || 'Workspaces';
  if (!workspace) {
    content.innerHTML = `<section class="page-heading"><div><div class="eyebrow">MAKE ROOM FOR YOUR EVENT</div><h1>Your workspaces</h1><p class="subtitle">Bring people together. Answer once, help everyone.</p></div><div class="workspace-actions"><button class="secondary-button" data-dialog="join">Join with code</button><button class="primary-button" data-dialog="create">＋ Create workspace</button></div></section><section class="workspace-section"><h2>My Workspaces</h2><p class="subtitle">Events you created and manage.</p>${workspaceCards(workspaces.filter(w => w.isOwner), true)}</section><section class="workspace-section"><h2>Joined Workspaces</h2><p class="subtitle">Events you’re part of.</p>${workspaceCards(workspaces.filter(w => !w.isOwner), false)}</section>`;
    return;
  }
  if (!workspace.isOwner && activeTab === 'inbox') activeTab = 'chat';
  const pending = workspace.questions.filter(q => !q.answer);
  content.innerHTML = `<section class="page-heading"><div><div class="eyebrow">${workspace.isOwner ? 'YOUR EVENT' : 'EVENT WORKSPACE'}</div><h1>${e(workspace.name)}</h1><p class="subtitle">${e(workspace.description)}</p></div>${workspace.isOwner ? `<div class="invite-box">Invite code <strong>${e(workspace.code)}</strong><small>Share this code with attendees</small></div>` : ''}</section><div class="workspace-tabs" role="tablist" aria-label="Workspace tabs">${[['chat','Chat'],['faq','FAQ'],...(workspace.isOwner ? [['inbox',`Owner inbox (${pending.length})`]] : [])].map(([key,label]) => `<button role="tab" aria-selected="${activeTab === key}" data-tab="${key}" class="${activeTab === key ? 'selected' : ''}">${e(label)}</button>`).join('')}</div><section class="event-panel" id="event-panel"></section>`;
  const panel = document.querySelector('#event-panel');
  if (activeTab === 'faq') {
    panel.innerHTML = `<h2>Frequently asked questions</h2><p class="subtitle">Approved answers appear here after 8 matching questions from at least 2 people.</p>${workspace.faqs.length ? workspace.faqs.map(f => `<article class="faq-item"><span class="status-pill">Asked ${f.count} times</span><h3>${e(f.question)}</h3><p class="message-text">${e(f.answer)}</p></article>`).join('') : '<div class="workspace-empty">No FAQs yet. Ask a question in Chat to get started.</div>'}`;
  } else if (activeTab === 'inbox') {
    panel.innerHTML = `<h2>Review & reply</h2><p class="subtitle">Approve each reply before it reaches the attendee. Your answers become saved suggestions for this event.</p>${pending.length ? pending.map(q => `<article class="question-item"><small>${e(q.author)} · ${e(new Date(q.createdAt).toLocaleString())}</small><h3>${e(q.text)}</h3><form data-answer="${e(q.id)}"><label class="field-label" for="draft-${e(q.id)}">${q.suggestion ? 'Suggested draft from a saved answer' : 'Write your first answer'}</label><textarea id="draft-${e(q.id)}" name="answer" rows="3" maxlength="5000" required>${e(draftCache.get(q.id) ?? q.suggestion)}</textarea><button class="primary-button">Approve & send</button></form></article>`).join('') : '<div class="workspace-empty">You’re all caught up. New questions will appear here.</div>'}`;
  } else {
    const mine = workspace.questions.filter(q => q.author === localStorage.getItem('quickreplyEmail'));
    panel.innerHTML = `<h2>Chat with the event team</h2><p class="subtitle">Your questions and replies are private to you and the event owner. Common answers are shared in FAQ.</p><div class="chat-history">${mine.length ? mine.map(q => `<article class="chat-thread"><div class="chat-question"><small>You · ${e(new Date(q.createdAt).toLocaleString())}</small><p class="message-text">${e(q.text)}</p></div><div class="chat-answer"><small>Event team</small><p class="message-text">${e(q.answer || 'Waiting for the event owner to review and reply…')}</p></div></article>`).join('') : '<div class="workspace-empty">Ask about schedules, location, tickets, or anything else about this event.</div>'}</div><form id="ask-form" class="ask-form"><label class="field-label" for="chat-question">Your question</label><textarea id="chat-question" name="text" rows="2" maxlength="500" placeholder="Ask a question about this event…" required>${e(draftCache.get(`ask-${workspace.id}`) || '')}</textarea><button class="primary-button">Send question →</button></form>`;
  }
}

function openWorkspaceDialog(mode) {
  workspaceMode = mode;
  document.querySelector('#workspace-form').reset();
  document.querySelector('#workspace-error').textContent = '';
  document.querySelector('#workspace-dialog-title').textContent = mode === 'create' ? 'Create an event workspace' : 'Join an event workspace';
  document.querySelector('#submit-workspace').textContent = mode === 'create' ? 'Create workspace' : 'Join workspace';
  document.querySelector('#create-fields').hidden = mode !== 'create';
  document.querySelector('#join-fields').hidden = mode !== 'join';
  document.querySelector('#event-name').required = mode === 'create';
  document.querySelector('#invite-code').required = mode === 'join';
  document.querySelector('#workspace-dialog').showModal();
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
content.addEventListener('click', event => {
  const target = event.target.closest('button'); if (!target) return;
  if (target.dataset.dialog) openWorkspaceDialog(target.dataset.dialog);
  if (target.dataset.open) { selectedId = target.dataset.open; activeTab = 'chat'; renderWorkspaces(); }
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
initialize();

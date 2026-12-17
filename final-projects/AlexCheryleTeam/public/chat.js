/* One-to-one friend chat. Message content is always escaped plain text. */
(()=>{
 const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const drafts=new Map();let current=null;
 const api=(method,data)=>window.AccountStore.social(method==='GET'?'/api/social/chat-history':'/api/social/messages','POST',data);
 function active(s){return current===s&&s.dialog.open}
 function notice(s,text){if(active(s))s.status.textContent=text}
 function saveDraft(s){drafts.set(s.friend.friendCode,{text:s.input.value,clientId:s.clientId})}
 function stop(s){clearTimeout(s.timer);s.timer=null}
 function shut(s){if(!active(s))return;saveDraft(s);stop(s);s.dialog.close()}
 function unavailable(s,error){if(!active(s))return;stop(s);s.unavailable=true;s.messages.clear();s.list.innerHTML='';s.input.disabled=true;s.send.disabled=true;s.older.disabled=true;notice(s,error.message)}
 function schedule(s){stop(s);if(active(s)&&!s.unavailable)s.timer=setTimeout(()=>{if(document.visibilityState==='hidden')schedule(s);else refresh(s)},5000)}
 function updateComposer(s){const count=[...s.input.value.trim()].length;s.count.textContent=count+' / 1,000';s.send.disabled=s.sending||s.unavailable||!s.loaded||count===0||count>1000}
 function renderMessages(s,position='keep'){
  const pane=s.list,oldHeight=pane.scrollHeight,oldTop=pane.scrollTop,nearBottom=oldHeight-oldTop-pane.clientHeight<90;
  const messages=[...s.messages.values()].sort((a,b)=>a.id-b.id);
  pane.setAttribute('aria-live',position==='older'?'off':'polite');
  pane.innerHTML=messages.length?messages.map(message=>{const date=new Date(message.createdAt);return '<li class="chat-message '+(message.mine?'chat-mine':'chat-theirs')+'"><div class="chat-message-author">'+(window.ProfilePictures?.markup(message.mine?window.ProfilePictures.getSelf()||{}:s.friend,'profile-picture-tiny')||'')+'<b>'+escape(message.mine?'You':s.friend.nickname)+'</b></div><p dir="auto">'+escape(message.body)+'</p><time datetime="'+date.toISOString()+'">'+escape(date.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))+'</time></li>'}).join(''):'<li class="chat-empty">Say 你好! Practice Mandarin or catch up with your friend.</li>';
  if(position==='older')pane.scrollTop=oldTop+(pane.scrollHeight-oldHeight);else if(position==='bottom'||nearBottom)pane.scrollTop=pane.scrollHeight;else pane.scrollTop=oldTop;
  window.ProfilePictures?.hydrate(pane);s.older.hidden=!s.hasOlder;pane.setAttribute('aria-live','polite');
 }
 async function refresh(s){
  if(!active(s)||s.reading||s.unavailable)return;s.reading=true;
  try{
   const newest=s.loaded?s.cursor:null;
   const result=await api('GET',{friendCode:s.friend.friendCode,...(newest!==null?{after:newest}:{})});if(!active(s))return;
   const profileChanged=s.friend.picture!==result.friend.picture||s.friend.nickname!==result.friend.nickname;s.friend=result.friend;s.title.textContent='Chat with '+s.friend.nickname;const peer=s.dialog.querySelector('#chat-peer-picture');if(peer&&window.ProfilePictures){peer.innerHTML=window.ProfilePictures.markup(s.friend);window.ProfilePictures.hydrate(peer)}
   const initial=!s.loaded;if(initial)s.hasOlder=result.hasMore;
   let changed=initial||profileChanged;for(const message of result.messages){if(!s.messages.has(message.id))changed=true;s.messages.set(message.id,message)}
   s.cursor=result.messages.length?result.messages.at(-1).id:(s.cursor??0);s.loaded=true;updateComposer(s);if(changed)renderMessages(s,initial?'bottom':'keep');notice(s,'Messages are up to date.');
   if(result.hasMore&&newest!==null){s.reading=false;return refresh(s)}
  }catch(error){if(error.status===401||error.status===403)unavailable(s,error);else notice(s,'Could not refresh messages. Your draft is safe. Tap Refresh to retry.')}finally{s.reading=false;schedule(s)}
 }
 async function older(s){
  if(!active(s)||s.loadingOlder||!s.messages.size||s.unavailable)return;s.loadingOlder=true;s.older.disabled=true;
  try{const result=await api('GET',{friendCode:s.friend.friendCode,before:Math.min(...s.messages.keys())});if(!active(s))return;for(const message of result.messages)s.messages.set(message.id,message);s.hasOlder=result.hasMore;renderMessages(s,'older');notice(s,'Earlier messages loaded.')}catch(error){if(error.status===401||error.status===403)unavailable(s,error);else notice(s,'Could not load earlier messages. Please try again.')}finally{s.loadingOlder=false;if(active(s))s.older.disabled=s.unavailable}
 }
 function pinyin(s){
  let choices=[],undo=null;
  const options=s.dialog.querySelector('#chat-pinyin-options'),convert=s.dialog.querySelector('#chat-convert'),undoButton=s.dialog.querySelector('#chat-undo');
  function refresh(){if(!active(s)||s.composing)return;const part=pinyinComposition(s.input.value);choices=part?coursePinyinCandidates(part.query):[];options.innerHTML=choices.map((choice,i)=>'<button type="button" class="secondary" data-chat-pinyin="'+i+'"><span lang="zh-CN">'+escape(choice.zh)+'</span> <small>'+escape(choice.py)+'</small></button>').join('');options.hidden=!choices.length;convert.disabled=!choices.length||s.unavailable;undoButton.hidden=!undo;options.querySelectorAll('[data-chat-pinyin]').forEach((button,i)=>button.onclick=()=>commit(choices[i]))}
  function commit(choice){if(!active(s)||s.composing||s.unavailable||!choices.includes(choice))return;const part=pinyinComposition(s.input.value);if(!part)return;const before=s.input.value;s.input.value=part.prefix+choice.zh+part.punctuation;undo={before,after:s.input.value};s.clientId=null;saveDraft(s);refresh();updateComposer(s);s.input.focus();notice(s,'Pinyin converted. Send when your message is ready.')}
  convert.onclick=()=>commit(choices[0]);undoButton.onclick=()=>{if(!undo||s.input.value!==undo.after||s.unavailable)return;s.input.value=undo.before;undo=null;s.clientId=null;saveDraft(s);refresh();updateComposer(s);s.input.focus()};
  s.input.oninput=event=>{if(s.composing||event.isComposing)return;if(undo&&s.input.value!==undo.after)undo=null;s.clientId=null;saveDraft(s);refresh();updateComposer(s)};
  s.input.oncompositionstart=()=>{s.composing=true};s.input.oncompositionend=()=>{s.composing=false;s.input.oninput({})};
  return {refresh,reset(){choices=[];undo=null;refresh()}};
 }
 async function send(s){
  if(!active(s)||s.composing||s.sending||s.unavailable||!s.loaded)return;
  const text=s.input.value.trim();if(!text||[...text].length>1000){notice(s,'Write a message using 1–1,000 characters.');return}
  s.clientId=s.clientId||crypto.randomUUID();const clientId=s.clientId,original=s.input.value;saveDraft(s);s.sending=true;updateComposer(s);notice(s,'Sending…');
  try{const result=await api('POST',{friendCode:s.friend.friendCode,body:text,clientId});
   if(!active(s)){if(drafts.get(s.friend.friendCode)?.clientId===clientId)drafts.delete(s.friend.friendCode);return}
   s.messages.set(result.message.id,result.message);renderMessages(s,'bottom');
   if(s.input.value===original&&s.clientId===clientId){s.input.value='';s.clientId=null;saveDraft(s);s.pinyin.reset()}
   notice(s,'Message sent.');
  }catch(error){if(error.status===401||error.status===403)unavailable(s,error);else notice(s,error.status===429?error.message:'Message was not confirmed. Your draft is still here; tap Send to retry.')}finally{s.sending=false;if(active(s))updateComposer(s)}
 }
 window.FriendChat={open(friend,{onBlocked}={}){
  if(current&&active(current))shut(current);
  const dialog=document.getElementById('friend-chat-dialog');
  dialog.innerHTML='<div class="friend-chat"><header class="chat-header"><div class="chat-heading"><span id="chat-peer-picture"></span><div><p class="eyebrow">FRIEND CHAT</p><h2 id="friend-chat-title"></h2><p>Mandarin practice or an everyday catch-up.</p></div></div><button class="secondary" id="chat-close" aria-label="Close chat">Close</button></header><div class="chat-toolbar"><button class="secondary" id="chat-refresh">Refresh</button><button class="secondary" id="chat-older" hidden>Earlier messages</button><button class="secondary" id="chat-block">Block friend</button></div><ol id="chat-messages" class="chat-messages" role="log" aria-label="Chat messages" aria-live="polite" aria-relevant="additions"></ol><p id="chat-status" class="chat-status" role="status">Opening chat…</p><form id="chat-form" class="chat-composer"><label for="chat-text">Your message</label><textarea id="chat-text" rows="3" maxlength="2000" placeholder="你好！How is your day?" dir="auto" aria-describedby="chat-input-help chat-count"></textarea><div class="chat-pinyin-tools"><button class="secondary" type="button" id="chat-convert" disabled>Convert pinyin</button><button class="secondary" type="button" id="chat-undo" hidden>Undo conversion</button></div><div id="chat-pinyin-options" class="chat-pinyin-options" role="group" aria-label="Chinese suggestions" hidden></div><p id="chat-input-help">Type Chinese, English, or another language. Optional pinyin conversion supports this course’s words and phrases: type nihao, then tap 你好. Ctrl or ⌘ + Enter sends; Enter adds a new line.</p><div class="chat-send-row"><span id="chat-count">0 / 1,000</span><button class="primary" id="chat-send" type="submit" disabled>Send</button></div></form></div>';
  const s={friend,dialog,onBlocked,messages:new Map(),loaded:false,unavailable:false,reading:false,sending:false,composing:false,hasOlder:false,title:dialog.querySelector('#friend-chat-title'),input:dialog.querySelector('#chat-text'),send:dialog.querySelector('#chat-send'),list:dialog.querySelector('#chat-messages'),status:dialog.querySelector('#chat-status'),count:dialog.querySelector('#chat-count'),older:dialog.querySelector('#chat-older')};
  current=s;s.title.textContent='Chat with '+friend.nickname;const draft=drafts.get(friend.friendCode);s.input.value=draft?.text||'';s.clientId=draft?.clientId||null;
  dialog.onclose=()=>{if(current!==s)return;saveDraft(s);stop(s);s.messages.clear();s.list.innerHTML='';current=null};
  dialog.oncancel=event=>{event.preventDefault();shut(s)};dialog.querySelector('#chat-close').onclick=()=>shut(s);dialog.querySelector('#chat-refresh').onclick=()=>refresh(s);s.older.onclick=()=>older(s);
  dialog.querySelector('#chat-block').onclick=async()=>{if(!active(s)||!confirm('Block this friend? This removes your connection and stops messages and friend requests between you.'))return;try{await window.AccountStore.social('/api/social/friends','POST',{action:'block',friendCode:s.friend.friendCode});if(!active(s))return;shut(s);onBlocked?.()}catch(error){notice(s,error.message)}};
  dialog.querySelector('#chat-form').onsubmit=event=>{event.preventDefault();if(!event.isComposing)send(s)};
  s.input.onkeydown=event=>{if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)&&!event.isComposing&&!s.composing&&event.keyCode!==229){event.preventDefault();send(s)}};
  dialog.showModal();s.pinyin=pinyin(s);s.pinyin.refresh();updateComposer(s);refresh(s);
 }};
 document.addEventListener('visibilitychange',()=>{if(current&&document.visibilityState==='visible')refresh(current)});
 window.addEventListener('storage',event=>{if(event.key==='smallsteps-account-v1'||event.key==='smallsteps-v1'){if(current){const s=current;stop(s);s.messages.clear();s.input.value='';s.list.innerHTML='';s.dialog.close();current=null}drafts.clear()}});
})();

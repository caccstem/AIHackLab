/* Friends use shareable FR codes; private SS account codes never enter this UI. */
(()=>{
 const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 window.FriendsSection={async render(root){
  let data=null,working=false;
  const active=()=>document.getElementById('friends-root')===root;
  const request=(path,method='GET',body)=>window.AccountStore.social('/api/social/'+path,method,body);
  function message(text){if(active())root.querySelector('#friends-status').textContent=text}
  function shell(){root.innerHTML='<div class="welcome"><div><p class="eyebrow">LEARN TOGETHER</p><h1>Friends</h1><p>A little encouragement for your Mandarin journey.</p></div><button class="secondary" id="friends-refresh">Refresh</button></div><p id="friends-status" role="status" aria-live="polite"></p><div id="friends-body"></div>';root.querySelector('#friends-refresh').onclick=load}
  function profileForm(profile){return '<form id="friend-name-form" class="friend-name-form"><label for="friend-nickname">Your name or nickname</label><p class="friend-help" id="friend-name-help">Choose what your friends will see. A nickname is welcome. Use 1–24 characters.</p><div class="friend-form-row"><input id="friend-nickname" name="nickname" autocomplete="nickname" maxlength="48" required aria-describedby="friend-name-help"><button class="primary" type="submit">'+(profile?'Save name':'Save name & unlock Friends')+'</button></div></form>'}
  function cards(people,actions,empty){if(!people.length)return '<p class="friends-empty">'+empty+'</p>';return '<ul class="friend-list">'+people.map(person=>'<li>'+(window.ProfilePictures?window.ProfilePictures.markup(person):'<span class="friend-initial" aria-hidden="true">'+escape([...person.nickname][0])+'</span>')+'<div class="friend-person"><b>'+escape(person.nickname)+'</b><small>'+escape(person.friendCode)+'</small></div><div class="friend-actions">'+actions.map(([action,label])=>'<button class="secondary" data-friend-action="'+action+'" data-friend-code="'+escape(person.friendCode)+'" aria-label="'+label+' '+escape(person.nickname)+'">'+label+'</button>').join('')+'</div></li>').join('')+'</ul>'}
  function draw(){
   if(!active())return;
   const body=root.querySelector('#friends-body'),profile=data?.profile;
   body.innerHTML='<section class="friends-profile"><p class="eyebrow">YOUR ACCOUNT NAME</p><h2>'+(profile?'Hello, '+escape(profile.nickname)+'!':'First, pick a name')+'</h2>'+profileForm(profile)+(profile?'<div class="friend-code-card"><div><label for="share-friend-code">Your shareable friend code</label><input id="share-friend-code" readonly aria-describedby="friend-code-help"></div><button class="secondary" id="copy-friend-code">Copy friend code</button><p id="friend-code-help">Share this FR code with friends so they can send you a request. Your private SS login code stays in My account.</p></div>':'<p>Save a name or nickname to get your friend code and start making friends.</p>')+'</section>';
   root.querySelector('#friend-nickname').value=profile?.nickname||'';
   root.querySelector('#friend-name-form').onsubmit=async event=>{event.preventDefault();if(working)return;working=true;const button=event.target.querySelector('button');button.disabled=true;message('Saving your name…');try{const result=await request('profile','PUT',{nickname:root.querySelector('#friend-nickname').value});if(!active())return;data={...data,profile:result.profile};await load();message('Your name is saved.')}catch(error){message(error.message)}finally{working=false;if(active())button.disabled=false}};
   if(!profile)return;
   window.ProfilePictures?.setSelf(profile);body.insertAdjacentHTML('beforeend','<div id="profile-picture-editor"></div>');window.ProfilePictures?.editor(root.querySelector('#profile-picture-editor'),profile,async saved=>{if(!active())return;data.profile=saved;draw();message('Profile picture saved!')});
   body.insertAdjacentHTML('beforeend','<section class="friend-add"><h2>Add a friend</h2><form id="friend-request-form"><label for="friend-code">Their friend code</label><div class="friend-form-row"><input id="friend-code" name="friendCode" placeholder="FR-…" autocomplete="off" autocapitalize="characters" spellcheck="false" required><button class="primary" type="submit">Send request</button></div></form></section><div class="friends-columns"><section class="friends-card"><h2>Requests for you <span>'+data.incoming.length+'</span></h2>'+cards(data.incoming,[['accept','Accept'],['decline','Decline'],['block','Block']],'No requests yet. Share your friend code to connect.')+'</section><section class="friends-card"><h2>Your friends <span>'+data.friends.length+'</span></h2>'+cards(data.friends,[['chat','Chat'],['remove','Remove'],['block','Block']],'Your accepted friends will appear here.')+'</section><section class="friends-card"><h2>Sent requests <span>'+data.outgoing.length+'</span></h2>'+cards(data.outgoing,[['cancel','Cancel']],'No requests waiting for a reply.')+'</section>'+(data.blocked.length?'<section class="friends-card"><h2>Blocked accounts</h2>'+cards(data.blocked,[['unblock','Unblock']],'')+'</section>':'')+'</div>');
   root.querySelector('#share-friend-code').value=profile.friendCode;
   root.querySelector('#copy-friend-code').onclick=async()=>{try{await navigator.clipboard.writeText(profile.friendCode);message('Friend code copied.')}catch{const input=root.querySelector('#share-friend-code');input.focus();input.select();message('Select and copy your friend code.')}};
   root.querySelector('#friend-request-form').onsubmit=event=>{event.preventDefault();action('send',root.querySelector('#friend-code').value)};
   root.querySelectorAll('[data-friend-action]').forEach(button=>button.onclick=()=>{if(button.dataset.friendAction==='chat'){const friend=data.friends.find(person=>person.friendCode===button.dataset.friendCode);if(friend)window.FriendChat.open(friend,{onBlocked:load});return}action(button.dataset.friendAction,button.dataset.friendCode)});
   window.ProfilePictures?.hydrate(root);
  }
  async function action(action,friendCode){
   if(working)return;
   if(action==='block'&&!confirm('Block this account? This removes your connection and stops friend requests between you.'))return;
   working=true;root.querySelectorAll('button').forEach(button=>button.disabled=true);message('Updating Friends…');
   try{const result=await request('friends','POST',{action,friendCode});if(!active())return;data=result;draw();message(({send:'Friend request sent!',accept:'You are now friends!',decline:'Request declined.',cancel:'Request canceled.',remove:'Friend removed.',block:'Account blocked.',unblock:'Account unblocked.'})[action])}catch(error){message(error.message)}finally{working=false;if(active())root.querySelectorAll('button').forEach(button=>button.disabled=false)}
  }
  async function load(){
   if(!active())return;const refresh=root.querySelector('#friends-refresh');refresh.disabled=true;message('Loading Friends…');
   try{const result=await request('profile');const latest=result.profile?await request('friends'):{profile:null};if(!active())return;data=latest;draw();message('')}catch(error){message(error.name==='AbortError'?'Could not connect. Tap Refresh to try again.':error.message);if(active()&&!data)root.querySelector('#friends-body').innerHTML='<div class="friends-card"><h2>Connect your account</h2><p>Open My account or Save account to connect, then refresh Friends. Your lessons are ready whenever you are.</p></div>'}finally{if(active())refresh.disabled=false}
  }
  shell();await load();
 }};
})();

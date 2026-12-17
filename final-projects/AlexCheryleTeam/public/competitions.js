/* Timed friend challenges. Questions, deadlines, and match points are server-owned. */
(()=>{
 const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const api=(action,body={})=>window.AccountStore.social('/api/social/competitions','POST',{action,...body});
 let current=null,refreshSection=null,sectionTimer=null;
 const active=s=>current===s&&s.dialog.open;
 function stop(s){clearInterval(s.tick);clearTimeout(s.poll);s.tick=null;s.poll=null}
 const portrait=person=>window.ProfilePictures?.markup(person)||'';
 function frame(s,html){if(!active(s))return;stop(s);s.content.innerHTML=html;window.ProfilePictures?.hydrate(s.content)}
 function error(s,message){s.phase='error';frame(s,'<div class="competition-message"><h3>Could not continue</h3><p>'+escape(message)+'</p><button class="primary" id="competition-reopen">Reload competition</button></div>');s.content.querySelector('#competition-reopen').onclick=()=>loadMatch(s)}
 function scoreboard(match){const you=window.ProfilePictures?.getSelf()||{nickname:'You'};return '<div class="competition-scoreboard"><article>'+portrait(you)+'<b>You</b><strong>'+match.you.score+'<small> match points</small></strong><span>'+match.you.correct+' / '+match.questionCount+' correct</span></article><article>'+portrait(match.friend)+'<b>'+escape(match.friend.nickname)+'</b><strong>'+(match.opponent.finished&&match.you.finished?match.opponent.score:'—')+'<small> match points</small></strong><span>'+(match.opponent.finished&&match.you.finished?match.opponent.correct+' / '+match.questionCount+' correct':match.opponent.finished?'Test complete':match.opponent.answered+' / '+match.questionCount+' answered')+'</span></article></div>'}
 function displayMatch(s,match){
  if(!active(s))return;s.match=match;s.phase='summary';
  if(match.you.finished){
   const title=match.winner==='you'?'You won!':match.winner==='friend'?match.friend.nickname+' wins!':match.winner==='draw'?'It’s a tie!':'Your test is complete!';
   frame(s,'<div class="competition-results"><p class="eyebrow">'+(match.winner?'FINAL RESULTS':'WAITING FOR YOUR FRIEND')+'</p><h3>'+escape(title)+'</h3>'+scoreboard(match)+'<p>'+(match.winner?'Both friends played the same questions. Higher score wins; ties use correct answers, then total response time.':'Your score is saved. The final comparison appears when your friend finishes.')+'</p><button class="secondary" id="competition-results-refresh">Refresh results</button></div>');s.content.querySelector('#competition-results-refresh').onclick=()=>loadMatch(s);
   if(!match.winner&&match.status==='active')s.poll=setTimeout(()=>loadMatch(s),5000);return;
  }
  const ready=match.status==='active';
  frame(s,'<div class="competition-intro"><p class="eyebrow">'+escape(match.lessonTitle)+'</p><h3>You vs. '+escape(match.friend.nickname)+'</h3><p>'+({pending:match.isChallenger?'Waiting for your friend to accept this challenge.':'Your friend invited you to a timed Mandarin mini test.',active:'Play when ready. Each friend takes the same test on their own device.',declined:'This invitation was declined.',cancelled:'This invitation was canceled.',expired:'This challenge expired. Create a new one in Compete.'})[match.status]+'</p><div class="competition-rules"><b>10 questions · 20 seconds each</b><p>Correct: 100 match points + up to 50 for speed.<br>Wrong or late: 0 points. Maximum: 1,500.</p><p>Once a question opens, its timer keeps running if you close the test. Match points compare this competition.</p></div>'+(ready?'<button class="primary" id="competition-start">'+(match.you.started?'Resume timed test':'Start timed test')+'</button>':match.status==='pending'&&!match.isChallenger?'<button class="primary" id="competition-accept">Accept challenge</button>':'')+'<button class="secondary" id="competition-check">Refresh status</button></div>');
  if(ready)s.content.querySelector('#competition-start').onclick=()=>openQuestion(s,'start');
  if(match.status==='pending'&&!match.isChallenger)s.content.querySelector('#competition-accept').onclick=async()=>{try{const result=await api('accept',{id:match.id});displayMatch(s,result.match);refreshSection?.()}catch(e){error(s,e.message)}};
  s.content.querySelector('#competition-check').onclick=()=>loadMatch(s);
 }
 async function loadMatch(s){if(!active(s))return;try{const result=await api('get',{id:s.id});if(active(s))displayMatch(s,result.match)}catch(e){error(s,e.message)}}
 function question(s,result){
  if(!active(s))return;if(!result.question){displayMatch(s,result.match);return}
  s.match=result.match;s.question=result.question;s.phase='question';s.deadline=performance.now()+result.question.remainingMs;
  const q=result.question,label={meaning:'Choose the meaning',pinyin:'Choose the pinyin',characters:'Choose the Chinese'}[q.mode];
  frame(s,'<div class="competition-question"><div class="competition-question-top"><span>Question '+(q.index+1)+' / '+s.match.questionCount+'</span><b>'+s.match.you.score+' match points</b></div><div class="competition-timer" role="progressbar" aria-label="Time remaining" aria-valuemin="0" aria-valuemax="20" aria-valuenow="20"><div id="competition-time-bar"></div></div><p id="competition-time-text" class="competition-time-text"></p><h3>'+label+'</h3><p class="competition-cue" dir="auto">'+escape(q.cue)+'</p><div class="competition-choices">'+q.options.map((option,i)=>'<button type="button" data-competition-choice="'+i+'" dir="auto">'+escape(option)+'</button>').join('')+'</div><div id="competition-feedback" role="status" aria-live="polite"></div></div>');
  s.content.querySelectorAll('[data-competition-choice]').forEach(button=>button.onclick=()=>answer(s,Number(button.dataset.competitionChoice)));
  function clock(){if(!active(s)||s.phase!=='question'){clearInterval(s.tick);return}const ms=Math.max(0,s.deadline-performance.now());s.content.querySelector('#competition-time-text').textContent=Math.ceil(ms/1000)+' seconds left';s.content.querySelector('#competition-time-bar').style.width=(ms/q.timeLimitMs*100)+'%';const timer=s.content.querySelector('.competition-timer');timer.setAttribute('aria-valuenow',Math.ceil(ms/1000));timer.classList.toggle('competition-time-low',ms<=5000);if(ms<=0)answer(s,null)}
  s.tick=setInterval(clock,100);clock();
 }
 async function openQuestion(s,action='question'){
  if(!active(s)||s.loading)return;s.loading=true;s.phase='loading';frame(s,'<p class="competition-message" role="status">Opening question…</p>');
  try{question(s,await api(action,{id:s.id}))}catch(e){error(s,e.message)}finally{s.loading=false}
 }
 async function answer(s,choice,retry=false){
  if(!active(s)||(!retry&&s.phase!=='question')||s.sending)return;
  const index=retry?s.pending.index:s.question.index;if(!retry)s.pending={index,choice};else choice=s.pending.choice;
  s.sending=true;s.phase='answering';stop(s);s.content.querySelectorAll('[data-competition-choice]').forEach(button=>button.disabled=true);
  let feedback=s.content.querySelector('#competition-feedback');feedback.textContent='Checking answer…';
  try{const result=await api('answer',{id:s.id,index,choice});if(!active(s))return;s.match=result.match;if(!result.feedback){displayMatch(s,result.match);return}
   const graded=result.feedback;s.phase='feedback';s.content.querySelectorAll('[data-competition-choice]').forEach(button=>{const value=Number(button.dataset.competitionChoice);if(value===graded.correctIndex)button.classList.add('competition-correct');else if(value===graded.choice)button.classList.add('competition-wrong')});
   feedback.innerHTML='<div class="competition-answer-result '+(graded.correct?'competition-answer-correct':'')+'"><b>'+(graded.correct?'Correct! +'+graded.points+' match points':graded.timedOut?'Time’s up · 0 points':'Keep practicing · 0 points')+'</b><p>'+escape(graded.explanation)+'</p><button type="button" class="primary" id="competition-next">'+(s.match.you.finished?'See results':'Next question')+'</button></div>';
   feedback.querySelector('#competition-next').onclick=()=>s.match.you.finished?displayMatch(s,s.match):openQuestion(s);
  }catch(e){if(!active(s))return;s.phase='retry';feedback.innerHTML='<p>'+escape(e.message)+' Your timer keeps running until the answer is saved.</p><button type="button" class="primary" id="competition-retry">Confirm answer</button>';feedback.querySelector('#competition-retry').onclick=()=>answer(s,choice,true)}finally{s.sending=false}
 }
 function close(s){if(!active(s))return;if(['question','answering','retry'].includes(s.phase)&&!confirm('Close the test? The current question’s timer will keep running. You can resume later.'))return;stop(s);s.dialog.close()}
 function open(id){
  if(current&&active(current))close(current);if(current&&active(current))return;
  const dialog=document.getElementById('competition-dialog');dialog.innerHTML='<div class="competition-dialog-shell"><div class="competition-dialog-heading"><div><p class="eyebrow">FRIEND COMPETITION</p><h2>Mandarin mini test</h2></div><button type="button" class="secondary" id="competition-close">Close</button></div><div id="competition-content"></div></div>';
  const s={id,dialog,content:dialog.querySelector('#competition-content'),phase:'loading'};current=s;
  dialog.querySelector('#competition-close').onclick=()=>close(s);dialog.oncancel=e=>{e.preventDefault();close(s)};dialog.onclose=()=>{if(current!==s)return;stop(s);s.content.innerHTML='';current=null;refreshSection?.()};dialog.showModal();loadMatch(s);
 }
 window.FriendCompetitions={open,async render(root,{friends,onRequests}={}){
  clearTimeout(sectionTimer);let busy=false,clientId=crypto.randomUUID();
  const visible=()=>root.isConnected!==false&&document.getElementById('friend-competitions-root')===root;
  root.innerHTML='<section class="competition-hub"><p class="eyebrow">A FRIENDLY CHALLENGE</p><h2>Friend competitions</h2><p>Take the same 10-question test and compare match points. Answer correctly and quickly to earn more.</p><p class="competition-hub-rules">20 seconds per question · 100 points for a correct answer · up to 50 speed bonus</p>'+(friends.length?'<form id="competition-create"><div><label for="competition-friend">Challenge a friend</label><select id="competition-friend">'+friends.map(friend=>'<option value="'+escape(friend.friendCode)+'">'+escape(friend.nickname)+'</option>').join('')+'</select></div><div><label for="competition-lesson">Lesson</label><select id="competition-lesson" disabled><option>Loading lessons…</option></select></div><button class="primary" id="competition-create-button" disabled>Send challenge</button></form>':'<p>Accept a friend request to start competing.</p><button type="button" class="primary" id="competition-find-friends">Find friends</button>')+'<p id="competition-hub-status" role="status"></p></section><section class="competition-recent"><div class="section-title"><h2>Recent challenges</h2><button type="button" class="secondary" id="competition-refresh">Refresh</button></div><div id="competition-list"></div></section>';
  const q=selector=>root.querySelector(selector),status=q('#competition-hub-status');
  const label=match=>({pending:match.isChallenger?'Waiting for reply':'New challenge',active:match.you.finished?'Waiting for your friend':match.you.started?'Test in progress':'Ready to play',finished:match.winner==='you'?'You won':match.winner==='friend'?match.friend.nickname+' won':'Draw',declined:'Declined',cancelled:'Canceled',expired:'Expired'})[match.status];
  async function load(){
   if(!visible()||busy)return;busy=true;q('#competition-refresh').disabled=true;
   try{const result=await api('list');if(!visible())return;
    if(friends.length){const select=q('#competition-lesson'),selected=select.value;select.innerHTML=result.lessons.map(lesson=>'<option value="'+lesson.id+'">'+(lesson.id+1)+'. '+escape(lesson.title)+'</option>').join('');if(result.lessons.some(lesson=>String(lesson.id)===selected))select.value=selected;select.disabled=false;q('#competition-create-button').disabled=false}
    q('#competition-list').innerHTML=result.matches.length?result.matches.map(match=>'<article class="competition-match-card"><div class="competition-match-friend">'+portrait(match.friend)+'<div><h3>'+escape(match.friend.nickname)+'</h3><p>'+escape(match.lessonTitle)+'</p></div></div><span class="competition-match-status">'+escape(label(match))+'</span><p>'+(match.you.finished?'Your score: '+match.you.score+' / 1,500':match.you.answered?'Your progress: '+match.you.answered+' / 10':'10 questions · same test for both friends')+'</p><div class="competition-match-actions">'+(match.status==='pending'&&!match.isChallenger?'<button class="primary" data-match-action="accept" data-match-id="'+match.id+'">Accept</button><button class="secondary" data-match-action="decline" data-match-id="'+match.id+'">Decline</button>':'<button class="'+(match.status==='active'&&!match.you.finished?'primary':'secondary')+'" data-match-open="'+match.id+'">'+(match.status==='active'&&!match.you.finished?(match.you.started?'Resume test':'Play test'):match.status==='finished'||match.you.finished?'Results':'View challenge')+'</button>')+(match.status==='pending'&&match.isChallenger?'<button class="secondary" data-match-action="cancel" data-match-id="'+match.id+'">Cancel</button>':'')+'</div></article>').join(''):'<p class="friends-empty">No challenges yet. Choose a friend and a lesson to send one.</p>';
    q('#competition-list').querySelectorAll('[data-match-open]').forEach(button=>button.onclick=()=>open(button.dataset.matchOpen));q('#competition-list').querySelectorAll('[data-match-action]').forEach(button=>button.onclick=async()=>{button.disabled=true;try{const result=await api(button.dataset.matchAction,{id:button.dataset.matchId});await load();if(button.dataset.matchAction==='accept')open(result.match.id)}catch(e){if(visible())status.textContent=e.message}finally{button.disabled=false}});
    window.ProfilePictures?.hydrate(root);status.textContent='';
   }catch(e){if(visible())status.textContent=e.message}finally{busy=false;if(visible()){q('#competition-refresh').disabled=false;clearTimeout(sectionTimer);sectionTimer=setTimeout(()=>{if(visible()&&document.visibilityState!=='hidden'&&!current)load();else if(visible())refreshLater()},10000)}}
  }
  function refreshLater(){clearTimeout(sectionTimer);if(visible())sectionTimer=setTimeout(()=>{if(visible())load()},10000)}
  refreshSection=()=>{if(visible())load()};q('#competition-refresh').onclick=load;
  if(friends.length){q('#competition-friend').onchange=q('#competition-lesson').onchange=()=>{clientId=crypto.randomUUID()};q('#competition-create').onsubmit=async event=>{event.preventDefault();if(busy)return;busy=true;q('#competition-create-button').disabled=true;status.textContent='Sending challenge…';try{const result=await api('create',{friendCode:q('#competition-friend').value,lesson:Number(q('#competition-lesson').value),clientId});if(!visible())return;clientId=crypto.randomUUID();busy=false;await load();open(result.match.id)}catch(e){if(visible())status.textContent=e.message}finally{busy=false;if(visible())q('#competition-create-button').disabled=false}}}else q('#competition-find-friends').onclick=onRequests;
  await load();
 }};
 document.addEventListener('visibilitychange',()=>{if(current&&active(current)&&document.visibilityState==='visible'){if(current.phase==='question')openQuestion(current);else if(current.phase==='summary')loadMatch(current)}});
 window.addEventListener('storage',event=>{if(event.key==='smallsteps-account-v1'||event.key==='smallsteps-v1'){clearTimeout(sectionTimer);refreshSection=null;if(current){const s=current;stop(s);s.content.innerHTML='';s.dialog.close();current=null}}});
})();

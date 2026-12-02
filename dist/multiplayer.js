const $=s=>document.querySelector(s),SESSION='pokemon-card-club-room';

let session=null,state=null,mode='solo',timer=null,busy=false,available=false,polling=false,leaving=false;

let countdownTimer=null,clockOffset=0;

try{session=JSON.parse(sessionStorage.getItem(SESSION));if(!session||!/^[A-Z2-9]{6}$/.test(session.code)||!/^[a-f0-9]{64}$/.test(session.token))session=null}catch{}

function remember(){try{if(session)sessionStorage.setItem(SESSION,JSON.stringify(session));else sessionStorage.removeItem(SESSION)}catch{$('#sync-status').textContent='This browser cannot save your session. Keep this tab open.'}}

const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');

async function request(method,body=null,credentials=session){

 const params=method==='GET'?`?code=${encodeURIComponent(credentials.code)}`:'';

 const response=await fetch('/api/room'+params,{method,headers:{'Content-Type':'application/json',...(credentials?{Authorization:'Bearer '+credentials.token}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(12000)});

 let data;try{data=await response.json()}catch{throw Error('Online rooms are unavailable on this host. Use the Vercel deployment with Redis enabled.')}

 if(!response.ok){const error=Error(data.error||'The room request failed.');error.status=response.status;throw error}return data;

}

function showMode(next){mode=next;$('#solo-mode').classList.toggle('active',next==='solo');$('#friend-mode').classList.toggle('active',next==='online');$('#solo-mode').setAttribute('aria-pressed',String(next==='solo'));$('#friend-mode').setAttribute('aria-pressed',String(next==='online'));$('#mode-label').textContent=next==='solo'?'PLAYER VS COMPUTER':'TWO PLAYERS · ONE ROOM';$('#room-controls').hidden=next!=='online'||!!session;$('#room-session').hidden=!session||next!=='online';$('#deal').hidden=next==='online'&&!session;$('#create-room').disabled=!available||busy;$('#join-room').disabled=!available||busy;$('#room-input').disabled=busy}

function apply(data){if(!session||data.code!==session.code||(state&&data.version<state.version))return;const changed=!state||data.version!==state.version;state=data;clockOffset=data.serverNow-Date.now();updateCountdown();$('#room-code').textContent=data.code;$('#sync-status').textContent=data.phase==='closed'?'A player left. Create a new room to play.':!data.joined?'Waiting for your friend to enter this code.':'Connected · Updates every 2 seconds';if(changed){const radio=document.querySelector(`[name="size"][value="${data.count}"]`);if(radio)radio.checked=true;window.dispatchEvent(new CustomEvent('online-state',{detail:data}))}showMode('online')}

function updateCountdown(){

 clearTimeout(countdownTimer);const label=$('#round-countdown');

 const active=session&&state?.phase==='playing'&&state.game?.result&&!state.game.finished&&state.nextRoundAt;

 label.hidden=!active;if(!active)return;

 const remaining=Math.max(0,Math.ceil((state.nextRoundAt-Date.now()-clockOffset)/1000));

 label.textContent=remaining?`Next round in ${remaining}…`:'Starting next round…';

 countdownTimer=setTimeout(()=>{updateCountdown();if(state?.nextRoundAt<=Date.now()+clockOffset&&!polling)poll()},remaining?200:1000);

}

function schedule(){clearTimeout(timer);if(session&&!leaving&&state?.phase!=='closed')timer=setTimeout(poll,state?.nextRoundAt?500:document.hidden?10000:2000)}

async function poll(){if(!session||polling||leaving){schedule();return}polling=true;const current=session;try{const data=await request('GET',null,current);if(session===current)apply(data)}catch(error){if(session===current)$('#sync-status').textContent=error.status===404?'This room expired. Leave it and create a new room.':'Connection interrupted. Reconnecting…'}finally{polling=false;schedule()}}

async function connect(action){if(busy||session)return;const code=$('#room-input').value.toUpperCase().trim();if(action==='join'&&!/^[A-Z2-9]{6}$/.test(code)){$('#connection-status').textContent='Enter the six-character room code.';$('#room-input').focus();return}busy=true;showMode('online');$('#connection-status').textContent=action==='create'?'Creating your room…':'Joining the room…';const credentials={code,token:token()};try{const data=await request('POST',{action,code,profile:window.getPlayerProfile?.(),count:Number(document.querySelector('[name="size"]:checked').value)},credentials);session={code:data.code,token:credentials.token};state=null;remember();apply(data);schedule()}catch(error){$('#connection-status').textContent=error.message}finally{busy=false;showMode('online')}}

async function action(detail){if(!session||busy||!state)return;busy=true;const current=session;try{apply(await request('POST',{...detail,code:session.code,version:state.version},current))}catch(error){$('#sync-status').textContent=error.message;if(error.status===409){try{apply(await request('GET',null,current));$('#sync-status').textContent='Room updated. Please try your move again.'}catch{}}}finally{busy=false;showMode('online')}}

window.addEventListener('online-action',event=>action(event.detail));

$('#create-room').onclick=()=>connect('create');$('#join-room').onclick=()=>connect('join');$('#room-input').addEventListener('keydown',event=>{if(event.key==='Enter')connect('join')});

$('#friend-mode').onclick=()=>{if(mode==='online')return;if(!session)window.dispatchEvent(new Event('online-lobby'));showMode('online');if(session&&!state)poll()};

function clearRoom(){clearTimeout(timer);session=null;state=null;updateCountdown();remember();leaving=false;window.dispatchEvent(new Event('offline-mode'));showMode('solo')}

const leave=document.createElement('dialog');leave.innerHTML='<p class="eyebrow">LEAVE THE TABLE</p><h2>Leave this room?</h2><p>This ends the room for both players. You can create a fresh room anytime.</p><div class="dialog-actions"><button class="primary" id="leave-confirm">Leave room</button><button class="text-button" id="leave-cancel">Keep playing</button></div>';document.body.append(leave);

$('#solo-mode').onclick=()=>{if(mode==='solo')return;if(session)leave.showModal();else{window.dispatchEvent(new Event('offline-mode'));showMode('solo')}};

$('#leave-room').onclick=()=>leave.showModal();$('#leave-cancel').onclick=()=>leave.close();

$('#leave-confirm').onclick=async()=>{if(leaving||busy)return;leaving=true;clearTimeout(timer);$('#leave-confirm').disabled=true;try{if(state)await request('POST',{action:'leave',code:session.code,version:state.version})}catch{}finally{leave.close();$('#leave-confirm').disabled=false;clearRoom()}};

$('#copy-code').onclick=async()=>{try{await navigator.clipboard.writeText(session.code);$('#copy-code').textContent='Copied';setTimeout(()=>$('#copy-code').textContent='Copy code',2000)}catch{$('#sync-status').textContent='Share this room code: '+session.code}};

document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session){clearTimeout(timer);poll()}});

window.addEventListener('online',()=>{if(session)poll()});

async function init(){try{const response=await fetch('/api/room?health=1',{cache:'no-store',signal:AbortSignal.timeout(6000)});const data=await response.json();available=response.ok&&data.configured===true&&data.connected===true;$('#connection-status').textContent=available?'Create a room, or enter your friend’s code.':(data.configured?'Redis connection failed. Check server configuration.':'Online rooms need Redis setup on the server. Computer mode is ready.')}catch{$('#connection-status').textContent='Online rooms need the Vercel backend. Computer mode is ready.'}showMode(session?'online':mode);if(session){$('#room-code').textContent=session.code;poll()}}

$('#copy-invite').onclick=async()=>{if(!session)return;const url=new URL(location.pathname,location.origin);url.searchParams.set('room',session.code);try{await navigator.clipboard.writeText(url.href);$('#sync-status').textContent='Invite link copied. Send it to your friend.'}catch{window.prompt('Copy this invite link',url.href)}};

const invite=new URL(location.href).searchParams.get('room')?.toUpperCase().trim();

if(session)showMode('online');else if(invite&&/^[A-Z2-9]{6}$/.test(invite)){window.dispatchEvent(new Event('online-lobby'));$('#room-input').value=invite;showMode('online')}

init();


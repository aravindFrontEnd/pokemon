import {AVATARS,cleanProfile,avatarMarkup} from './profile.mjs';
import {createCryPlayer} from './audio.mjs';
import {STATS,prepare,deal,battle,bestStat,nextRound,shuffleDecks} from './game.mjs';
const $=s=>document.querySelector(s),name=s=>s.split('-').map(p=>p[0].toUpperCase()+p.slice(1)).join(' ');
let cards=[],game=null,shuffled=false,online=false,onlineState=null,computerCall=null,revealing=false,revealRun=0;
let autoRounds=true,soloTimer=null,soloStage=null,soloDeadline=0;
try{autoRounds=localStorage.getItem('card-club-auto-rounds')!=='false'}catch{}
function clearSoloCountdown(){clearTimeout(soloTimer);soloTimer=null;soloStage=null;soloDeadline=0}
function syncPace(){
 const automatic=online?onlineState?.autoRounds!==false:autoRounds;
 $('#auto-rounds').setAttribute('aria-checked',String(automatic));$('#auto-rounds').disabled=online&&(!onlineState?.code||onlineState?.phase==='closed');
 $('#pace-label').textContent=automatic?'Auto rounds':'Manual rounds';$('#pace-detail').textContent=automatic?'5-second countdown':'Tap to continue';
 if(online){clearSoloCountdown();return}
 const stage=autoRounds&&!game?.finished?(game?.result||computerCall):null;
 if(!stage){clearSoloCountdown();$('#round-countdown').hidden=true;return}
 $('#next').hidden=true;
 if(soloStage!==stage){clearSoloCountdown();soloStage=stage;soloDeadline=Date.now()+5000}
 clearTimeout(soloTimer);
 function tick(){
  if(online||!autoRounds||game?.finished||soloStage!==stage)return;
  const seconds=Math.max(0,Math.ceil((soloDeadline-Date.now())/1000));
  $('#round-countdown').hidden=false;$('#round-countdown').textContent=seconds?`${computerCall?'Revealing cards':'Next round'} in ${seconds}…`:'Starting…';
  if(!seconds&&!revealing&&!$('#restart-dialog').open){clearSoloCountdown();$('#round-countdown').hidden=true;advanceSolo();return}
  soloTimer=setTimeout(tick,100);
 }
 tick();
}
$('#auto-rounds').onclick=()=>{
 if(revealing)return;
 if(online){window.dispatchEvent(new CustomEvent('online-action',{detail:{action:'pace',autoRounds:onlineState?.autoRounds===false}}));return}
 autoRounds=!autoRounds;try{localStorage.setItem('card-club-auto-rounds',String(autoRounds))}catch{}render();
};
let playerProfile=cleanProfile();
try{playerProfile=cleanProfile(JSON.parse(localStorage.getItem('card-club-profile')))}catch{}
window.getPlayerProfile=()=>({...playerProfile});
function paintAvatar(element,key){const a=AVATARS[key]||AVATARS.bolt;element.innerHTML=avatarMarkup(key);element.style.background=a.color;element.style.color=a.ink}
function updateProfilePicker(){
 $('#player-name').value=playerProfile.name==='Player'?'':playerProfile.name;paintAvatar($('#profile-preview'),playerProfile.avatar);
 $('#avatar-options').replaceChildren(...Object.entries(AVATARS).map(([key,a])=>{const b=document.createElement('button');b.type='button';b.className='avatar-option';b.innerHTML=avatarMarkup(key);b.style.setProperty('--avatar-color',a.color);b.style.setProperty('--avatar-ink',a.ink);b.setAttribute('aria-label',a.label);b.title=a.label;b.setAttribute('aria-pressed',String(playerProfile.avatar===key));b.disabled=!!onlineState?.code;b.onclick=()=>{playerProfile.avatar=key;saveProfile();updateProfilePicker();render()};return b}));
 $('#player-name').disabled=!!onlineState?.code;$('#profile-note').textContent=onlineState?.code?'Your profile is set for this room. Leave to change it.':'Pick an icon to bring to the table.';
}
function saveProfile(){try{localStorage.setItem('card-club-profile',JSON.stringify(playerProfile))}catch{}}
$('#player-name').addEventListener('input',event=>{playerProfile=cleanProfile({...playerProfile,name:event.target.value});saveProfile();render()});
updateProfilePicker();
const opponentName=()=>online?(onlineState?.profiles?.[1]?.name||'Friend'):'Computer';
const cries=createCryPlayer();
const speakerIcon='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></svg>';
function updateSoundButton(){const button=$('#sound-toggle');button.setAttribute('aria-pressed',String(cries.enabled));button.innerHTML=speakerIcon+'<span>Sound '+(cries.enabled?'on':'off')+'</span>';button.setAttribute('aria-label',cries.enabled?'Mute Pokémon cries':'Enable Pokémon cries')}
$('#sound-toggle').onclick=()=>{cries.setEnabled(!cries.enabled);updateSoundButton()};updateSoundButton();
document.addEventListener('pointerdown',()=>cries.unlock(),{passive:true});document.addEventListener('keydown',()=>cries.unlock());document.addEventListener('visibilitychange',()=>{if(document.hidden)cries.stop()});

function cardView(p,side,sample=false){
 const card=document.createElement('article');card.className='card'+(game?.result?.winner===side?' win':'');card.dataset.type=p.types[0];card.setAttribute('aria-label',`${side==='player'?'Your':opponentName()+'’s'} card: ${name(p.name)}`);
 const top=document.createElement('div');top.className='card-top';const heading=document.createElement('h3');heading.textContent=name(p.name);const hp=document.createElement('span');hp.className='hp';hp.innerHTML=`HP <b>${p.hp}</b>`;top.append(heading,hp);
 const type=document.createElement('div');type.className='type-line';const species=document.createElement('span');species.textContent=p.types.map(name).join(' / ');const number=document.createElement('strong');number.textContent='NO. '+String(p.id).padStart(3,'0');type.append(species,number);
 const art=document.createElement('div');art.className='art';const fallback=document.createElement('span');fallback.className='image-fallback';fallback.textContent=name(p.name);fallback.hidden=true;const img=document.createElement('img');img.src=p.artwork;img.alt=name(p.name);img.addEventListener('error',()=>{img.hidden=true;fallback.hidden=false},{once:true});const hear=document.createElement('button');hear.className='cry-button';hear.innerHTML=speakerIcon;hear.setAttribute('aria-label','Play '+name(p.name)+'’s cry');hear.title='Hear '+name(p.name);hear.onclick=async()=>{if(revealing)return;cries.setEnabled(true);updateSoundButton();const played=await cries.play(p);hear.title=played?'Playing '+name(p.name)+'’s cry':'Could not play this cry. Try again.';hear.setAttribute('aria-label',(played?'Replay ':'Retry ')+name(p.name)+'’s cry')};art.append(fallback,img,hear);
 const rank=document.createElement('div');rank.className='card-rank';rank.innerHTML=`<span>BASE TOTAL ${p.total}</span><b>★ POWER RANK #${p.rank}</b>`;
 const grid=document.createElement('div');grid.className='stat-grid';for(const [key,label,unit]of STATS){const button=document.createElement('button');button.className='stat'+((game?.result?.key||computerCall)===key?' called':'');button.dataset.stat=key;button.disabled=sample||side==='computer'||game?.caller!=='player'||!!game?.result||!!game?.finished;button.setAttribute('aria-label',`Call ${label}: ${p[key]}${unit?' '+unit:''}${key==='rank'?', lower wins':''}`);button.innerHTML=`<span>${label}</span><strong>${key==='rank'?'#':''}${p[key]}${unit?`<small>${unit}</small>`:''}</strong>`;button.onclick=()=>online?window.dispatchEvent(new CustomEvent('online-action',{detail:{action:'call',stat:key}})):play(key);grid.append(button)}
 card.append(top,type,art,rank,grid);return card;
}
function back(){const card=document.createElement('div');card.className='card-back';card.setAttribute('aria-label',opponentName()+' card is face down');card.innerHTML='<span class="back-brand">POKÉMON</span><img class="ball" src="./assets/poke-ball.png" alt="" width="80" height="80"><span class="back-note">CARD CLUB</span>';if(computerCall&&!online){const call=document.createElement('div');call.className='call-announcement';const label=document.createElement('span');label.textContent='Computer calls';const stat=document.createElement('strong');stat.textContent=STATS.find(s=>s[0]===computerCall)[1];call.append(label,stat);card.replaceChildren(call)}return card}
function render(){
 renderGame();
 syncPace();
 document.body.classList.toggle('match-active',!!game&&!game.finished);
 const own=onlineState?.profiles?.[0]||playerProfile,other=onlineState?.profiles?.[1];
 $('#player-display-name').textContent=own.name;paintAvatar($('#player-avatar'),own.avatar);
 $('#opponent-name').textContent=opponentName();if(online&&other)paintAvatar($('#opponent-avatar'),other.avatar);
 for(const selector of ['#message','#explanation','#turn-label','#next']){const el=$(selector);el.textContent=el.textContent.replace(/\b(?:Your friend|your friend|Friend|FRIEND|friend|Computer|COMPUTER|computer|You|YOU|you)\b/g,word=>/friend/i.test(word)?opponentName():/computer/i.test(word)?'Computer':own.name)}
}
function renderGame(){
 if(online){renderOnline();return}
 $('#deal').disabled=!cards.length;
 if(!game){$('#player-card').replaceChildren(cardView(cards.find(c=>c.id===25),'player',true));$('#computer-card').replaceChildren(back());return}
 const result=game.result;const p=result?.player||game.player[0],c=result?.computer;
 $('#player-card').replaceChildren(cardView(p,'player'));$('#computer-card').replaceChildren(c?cardView(c,'computer'):back());$('#player-count').textContent=game.player.length;$('#computer-count').textContent=game.computer.length;
 $('#next').hidden=(!result&&!computerCall)||!!game.finished;$('#next').disabled=false;$('#next').textContent=computerCall?'Reveal cards':game.caller==='computer'?'Next round · Computer calls':'Next round · Your call';$('#shuffle').disabled=!result||!!game.finished||shuffled;$('#shuffle').textContent=shuffled?'✓ Both decks shuffled':'⤨ Shuffle both decks';
 if(result){const label=STATS.find(s=>s[0]===result.key)[1];$('#turn-label').textContent=`${result.caller==='player'?'YOU':'COMPUTER'} CALLED ${label.toUpperCase()}`;$('#message').textContent=result.winner==='tie'?'A tie. Cards go back.':result.winner==='player'?'That round is yours.':'Computer takes this one.';$('#explanation').textContent=`${name(p.name)} ${p[result.key]} vs ${name(c.name)} ${c[result.key]}. ${result.key==='rank'?'Lower rank wins.':'Higher wins.'} ${result.winner==='tie'?'The caller switches.':'Both cards join the winner’s deck.'}`}
 else{$('#turn-label').textContent='YOUR TURN TO CALL';$('#message').textContent='Choose your strongest stat.';$('#explanation').textContent='Tap a stat on your card to reveal your opponent. Lower power rank is better.'}
 if(computerCall){const label=STATS.find(s=>s[0]===computerCall)[1];$('#turn-label').textContent='COMPUTER’S TURN';$('#message').textContent='Computer calls '+label+'.';$('#explanation').textContent=(computerCall==='rank'?'Lower rank wins.':'Higher '+label.toLowerCase()+' wins.')+(autoRounds?' The cards will reveal after the countdown.':' Reveal the cards when you’re ready.');}
 if(game.finished){$('#turn-label').textContent=game.round>=100?'100-ROUND LIMIT REACHED':'ALL CARDS COLLECTED';$('#message').textContent=game.finished==='tie'?'An even match. Play again?':game.finished==='player'?'You won the match!':'Computer won the match.';$('#explanation').textContent=`Final decks: you ${game.player.length} · computer ${game.computer.length}. Deal a new match above.`;$('#deal').textContent='Play again · Shuffle & deal'}
}
function cancelReveal(){cries.stop();revealRun++;revealing=false;document.querySelectorAll('.reveal-overlay').forEach(overlay=>{overlay.getAnimations({subtree:true}).forEach(animation=>animation.cancel());overlay.remove()});$('.table').removeAttribute('aria-busy')}
async function reveal(action,label,getCry){
 if(revealing)return;
 cries.stop();const run=++revealRun;revealing=true;
 const overlay=document.createElement('div');overlay.className='reveal-overlay';overlay.setAttribute('role','status');
 const ball=document.createElement('img');ball.src='./assets/poke-ball.png';ball.alt='';ball.width=90;ball.height=90;
 const caption=document.createElement('span');caption.textContent=label;overlay.append(ball,caption);$('#computer-card').append(overlay);
 $('.table').setAttribute('aria-busy','true');$('#message').textContent=label;$('#turn-label').textContent=game?.caller==='computer'?(online?'FRIEND’S TURN':'COMPUTER’S TURN'):'YOUR TURN';$('#explanation').textContent='The Poké Ball is spinning. Your cards will appear in a moment.';
 document.querySelectorAll('.stat,.cry-button,#next,#shuffle,#deal,#auto-rounds').forEach(button=>button.disabled=true);
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  await ball.animate([{transform:'rotate(0deg) scale(.85)'},{transform:'rotate(320deg) scale(1.15)',offset:.5},{transform:'rotate(720deg) scale(1)'}],{duration:1000,easing:'cubic-bezier(.35,0,.25,1)'}).finished.catch(()=>{});
 }
 if(run!==revealRun)return;
 revealing=false;overlay.remove();$('.table').removeAttribute('aria-busy');action();
 $('#computer-card').firstElementChild?.classList.add('reveal-enter');if(getCry&&!document.hidden)cries.play(getCry());
}
function play(key){if(!game||game.result||game.finished||revealing)return;document.querySelector(`#player-card [data-stat="${key}"]`)?.classList.add('called');reveal(()=>{computerCall=null;game=battle(game,key);render()},'Revealing the cards…',()=>game.result.computer)}
$('#deal').onclick=()=>{if(revealing)return;if(online){window.dispatchEvent(new CustomEvent('online-action',{detail:{action:'start'}}));return}if(game&&!game.finished){$('#restart-dialog').showModal();return}start()};
function start(){clearSoloCountdown();cancelReveal();computerCall=null;game=deal(cards,Number(document.querySelector('[name="size"]:checked').value));shuffled=false;$('#deal').textContent='New match · Shuffle & deal';render();cries.play(game.player[0]);$('.table').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'})}
function advanceSolo(){if(revealing||online)return;if(computerCall){play(computerCall);return}if(!game?.result||game.finished)return;game=nextRound(game);shuffled=false;render();if(game.caller==='computer')reveal(()=>{computerCall=bestStat(game.computer[0],cards);render()},'Computer is choosing a stat…');else reveal(()=>render(),'Drawing your next card…',()=>game.player[0])}
$('#next').onclick=()=>{if(revealing)return;if(online){window.dispatchEvent(new CustomEvent('online-action',{detail:{action:'next'}}));return}advanceSolo()};
$('#shuffle').onclick=()=>{if(revealing)return;if(online){window.dispatchEvent(new CustomEvent('online-action',{detail:{action:'shuffle'}}));return}if(!game?.result||game.finished||shuffled)return;game=shuffleDecks(game);shuffled=true;render();$('#explanation').textContent+=' Both decks shuffled for the next round.'};
$('#rules').onclick=()=>$('#rules-dialog').showModal();$('.close').onclick=()=>$('#rules-dialog').close();$('#rules-dialog').addEventListener('click',e=>{if(e.target===$('#rules-dialog'))$('#rules-dialog').close()});
const restart=document.createElement('dialog');restart.id='restart-dialog';restart.innerHTML='<p class="eyebrow">FRESH START</p><h2>Deal a new match?</h2><p>Your current match will end. Both decks will be shuffled and dealt again.</p><div style="display:flex;gap:16px"><button class="primary" id="restart-confirm">Deal new match</button><button class="text-button" id="restart-cancel">Keep playing</button></div>';document.body.append(restart);$('#restart-confirm').onclick=()=>{restart.close();start()};$('#restart-cancel').onclick=()=>restart.close();
async function load(){try{const response=await fetch('./pokemon.json');if(!response.ok)throw Error('Collection unavailable');cards=prepare(await response.json());$('#deal').disabled=false;$('#deal').textContent='Shuffle & deal';$('#load-status').textContent='Shuffled fresh. No duplicate cards in a deal.';render()}catch{$('#load-status').textContent='Could not load the collection. Please try again.';$('#deal').disabled=false;$('#deal').textContent='Retry loading';$('#deal').onclick=()=>location.reload()}}
load();

function renderOnline(){
 const state=onlineState,g=state?.game;game=g;updateProfilePicker();
 $('#opponent-name').textContent=opponentName();$('#opponent-avatar').textContent='P2';$('#opponent-description').textContent='Friend card is face down';
 $('#deal').disabled=!state||!state.joined||state.seat!==0||!!(g&&!g.finished)||state.phase==='closed';$('#deal').textContent=state?.seat===1?'Room creator deals':g?.finished?'Rematch · Shuffle & deal':'Deal the room';
 $('#sizes').disabled=!!state?.code;$('#next').hidden=state?.autoRounds!==false||!g?.result||!!g.finished;$('#next').disabled=false;$('#next').textContent='Next round';$('#shuffle').disabled=!g?.result||!!g.finished||state?.ready||state?.shuffled;$('#shuffle').textContent=state?.shuffled?'✓ Your deck shuffled':'⤨ Shuffle my deck';
 $('#player-count').textContent=g?.playerCount??'—';$('#computer-count').textContent=g?.computerCount??'—';
 $('#player-card').replaceChildren(g?.card?cardView(g.card,'player'):back());$('#computer-card').replaceChildren(g?.result?cardView(g.result.computer,'computer'):back());
 if(!g){$('#turn-label').textContent='ROOM '+(state?.code||'');$('#message').textContent=state?.joined?(state.seat===0?'Your friend joined. Deal the cards.':'You joined. Waiting for the creator to deal.'):'Share the code to invite a friend.';$('#explanation').textContent='Each player joins on their own browser or device. The room lasts 24 hours after the last move.';if(!state?.code){$('#message').textContent='Create a room or enter your friend’s code.';$('#explanation').textContent='Leave this room and create a new one to play again.'}return}

 if(g.result){const r=g.result,label=STATS.find(s=>s[0]===r.key)[1];$('#turn-label').textContent=`${r.caller==='player'?'YOU':'FRIEND'} CALLED ${label.toUpperCase()}`;$('#message').textContent=r.winner==='tie'?'A tie. Cards go back.':r.winner==='player'?'That round is yours.':'Your friend takes this one.';$('#explanation').textContent=`${name(r.player.name)} ${r.player[r.key]} vs ${name(r.computer.name)} ${r.computer[r.key]}. ${r.key==='rank'?'Lower rank wins.':'Higher wins.'} ${g.finished?'':state.autoRounds===false?'Either player can start the next round.':'The next round starts automatically.'}`}
 else{$('#turn-label').textContent=g.caller==='player'?'YOUR TURN TO CALL':'FRIEND’S TURN TO CALL';$('#message').textContent=g.caller==='player'?'Choose your strongest stat.':'Your friend is choosing a stat.';$('#explanation').textContent='Both cards reveal together when the caller chooses. Lower power rank is better.'}
 if(g.finished){$('#turn-label').textContent=g.round>=100?'100-ROUND LIMIT REACHED':'ALL CARDS COLLECTED';$('#message').textContent=g.finished==='tie'?'The match is a draw.':g.finished==='player'?'You won the match!':'Your friend won the match.';$('#explanation').textContent=`Final decks: you ${g.playerCount} · friend ${g.computerCount}. The room creator can deal a rematch.`}
 if(state.phase==='closed'){$('#message').textContent='A player left the room.';$('#explanation').textContent='Leave this room and create a new one to play again.';$('#next').hidden=true;$('#shuffle').disabled=true;document.querySelectorAll('.stat').forEach(button=>button.disabled=true)}
}
window.addEventListener('online-lobby',()=>{cancelReveal();computerCall=null;online=true;onlineState={phase:'waiting',joined:false,seat:0};render()});
window.addEventListener('online-state',event=>{const incoming=event.detail,previous=onlineState;cancelReveal();computerCall=null;online=true;if(incoming.game?.result&&previous?.game&&!previous.game.result&&incoming.phase==='playing'){const result=incoming.game.result,label=STATS.find(s=>s[0]===result.key)[1];reveal(()=>{onlineState=incoming;render()},(result.caller==='player'?'You call ':'Friend calls ')+label+'…',()=>incoming.game.result.computer)}else{onlineState=incoming;render();if(incoming.game?.card&&!incoming.game.result&&incoming.game.round!==previous?.game?.round&&!document.hidden)cries.play(incoming.game.card)}});
window.addEventListener('offline-mode',()=>{cancelReveal();computerCall=null;online=false;onlineState=null;updateProfilePicker();game=null;shuffled=false;$('#sizes').disabled=false;$('#deal').disabled=!cards.length;$('#deal').textContent='Shuffle & deal';$('#opponent-name').textContent='Computer';$('#opponent-avatar').textContent='CPU';$('#opponent-description').textContent='Computer card is face down';$('#next').hidden=true;$('#shuffle').disabled=true;$('#shuffle').textContent='⤨ Shuffle both decks';$('#player-count').textContent='—';$('#computer-count').textContent='—';$('#turn-label').textContent='YOUR FIRST CHALLENGER AWAITS';$('#message').textContent='Deal the cards to get started.';$('#explanation').textContent='Choose 10, 15, or 20 cards for each side.';render()});

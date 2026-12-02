const button=document.querySelector('#landscape-play'),exit=document.querySelector('#exit-landscape'),help=document.querySelector('#landscape-help');
const landscape=matchMedia('(orientation: landscape)');
let enabled=false,requestedFullscreen=false;
function sync(){
 document.body.classList.toggle('landscape-play',enabled&&landscape.matches);
 button.setAttribute('aria-pressed',String(enabled));button.textContent=enabled?'Cancel landscape':'Play in landscape';exit.hidden=!enabled;
 help.textContent=enabled?'Turn your phone sideways. If it stays upright, turn off your phone’s rotation lock.':'Turn your phone sideways to see both cards together.';
 if(enabled&&landscape.matches&&document.body.classList.contains('match-active'))document.querySelector('.table').scrollIntoView({block:'start'});
}
async function stop(){
 enabled=false;screen.orientation?.unlock?.();sync();
 if(requestedFullscreen&&document.fullscreenElement){try{await document.exitFullscreen()}catch{}}
 requestedFullscreen=false;
}
button.addEventListener('click',async()=>{
 if(enabled){await stop();return}
 enabled=true;sync();
 try{if(!document.fullscreenElement&&document.documentElement.requestFullscreen){await document.documentElement.requestFullscreen();requestedFullscreen=true}}catch{}
 if(!enabled)return;
 try{await screen.orientation?.lock?.('landscape')}catch{}
 sync();
});
exit.addEventListener('click',stop);
landscape.addEventListener('change',sync);
document.addEventListener('fullscreenchange',()=>{if(requestedFullscreen&&!document.fullscreenElement){requestedFullscreen=false;enabled=false;screen.orientation?.unlock?.();sync()}});

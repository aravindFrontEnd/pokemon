export function createCryPlayer({makeContext=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)(),fetchAudio=globalThis.fetch,storage=globalThis.localStorage}={}){
 let enabled=true,context=null,gain=null,source=null,generation=0;
 try{enabled=storage?.getItem('pokemon-sound')!=='off'}catch{}
 function stop(){generation++;if(source){try{source.stop()}catch{}source=null}}
 function unlock(){if(!enabled)return;try{if(!context){context=makeContext();gain=context.createGain();gain.gain.value=.45;gain.connect(context.destination)}if(context.state==='suspended')context.resume().catch(()=>{})}catch{}}
 async function play(card){
  stop();if(!enabled||!card?.id)return false;
  const request=generation;unlock();if(!context)return false;
  try{const response=await fetchAudio(card.cry||`./assets/cries/${card.id}.m4a`);if(!response.ok)return false;const buffer=await context.decodeAudioData(await response.arrayBuffer());if(request!==generation||!enabled)return false;if(context.state==='suspended')await context.resume();if(request!==generation||!enabled||context.state!=='running')return false;source=context.createBufferSource();source.buffer=buffer;source.connect(gain);source.start();return true}catch{return false}
 }
 return{play,stop,unlock,get enabled(){return enabled},setEnabled(value){enabled=!!value;if(!enabled)stop();else unlock();try{storage?.setItem('pokemon-sound',enabled?'on':'off')}catch{}}};
}

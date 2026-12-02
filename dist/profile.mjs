export const AVATARS={
 bolt:{label:'Bolt',color:'#fff3c4',ink:'#9b6a00',path:'m13 2-9 12h7l-1 8 10-12h-7l1-8Z'},
 flame:{label:'Flame',color:'#ffe6dc',ink:'#c45130',path:'M12 3c2 5 6 6 6 11a6 6 0 0 1-12 0c0-3 2-5 3-7 0 4 2 4 3 6 2-3 2-6 0-10Z'},
 star:{label:'Star',color:'#eee8ff',ink:'#7953b5',path:'m12 3 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1 3-6Z'},
 leaf:{label:'Leaf',color:'#e4f2e4',ink:'#4d8552',path:'M20 4C8 2 2 8 5 15s15 5 15-11ZM5 20 16 9'},
 moon:{label:'Moon',color:'#e5edff',ink:'#5775b7',path:'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z'},
 heart:{label:'Heart',color:'#ffe5ef',ink:'#bc5278',path:'M12 21 3 12C-3 5 7-1 12 6c5-7 15-1 9 6l-9 9Z'}
};
export function cleanProfile(value={}){return {name:typeof value?.name==='string'?value.name.replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,20)||'Player':'Player',avatar:Object.hasOwn(AVATARS,value?.avatar)?value.avatar:'bolt'}}
export function avatarMarkup(key){const a=AVATARS[key]||AVATARS.bolt;return `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${a.path}"/></svg>`}

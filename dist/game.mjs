export const STATS=[['hp','HP',''],['attack','Attack',''],['defense','Defense',''],['speed','Speed',''],['weight','Weight','kg'],['rank','Power rank','']];
export function prepare(data){
 if(!Array.isArray(data)||data.length<40)throw Error('The card collection is incomplete.');
 const cards=data.map(p=>{const stats=Object.fromEntries(p.stats.map(s=>[s.stat.name,s.base_stat]));if(!Number.isInteger(p.id)||!p.name||p.stats.length!==6||p.stats.some(s=>!Number.isFinite(s.base_stat))||!Number.isFinite(p.weight))throw Error('Invalid card data.');return{id:p.id,name:p.name,cry:p.cry||`./assets/cries/${p.id}.m4a`,artwork:p.artwork||`./assets/pokemon/${p.id}.png`,types:p.types.map(t=>t.type.name),...stats,weight:p.weight/10,total:p.stats.reduce((n,s)=>n+s.base_stat,0)}});
 const totals=[...new Set(cards.map(c=>c.total))].sort((a,b)=>b-a);
 return cards.map(c=>({...c,rank:totals.indexOf(c.total)+1}));
}
export function shuffle(cards,random=Math.random){const deck=[...cards];for(let i=deck.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}return deck}
export function deal(cards,count,random=Math.random){if(![10,15,20].includes(count)||cards.length<count*2)throw Error('Choose 10, 15, or 20 cards per player.');const deck=shuffle(cards,random);return{player:deck.slice(0,count),computer:deck.slice(count,count*2),caller:'player',round:1,result:null,finished:null,history:[]}}
export function bestStat(card,collection){return STATS.map(([key])=>({key,score:collection.filter(c=>key==='rank'?c[key]>card[key]:c[key]<card[key]).length})).sort((a,b)=>b.score-a.score)[0].key}
export function battle(game,key){
 if(game.result||game.finished||!STATS.some(s=>s[0]===key))throw Error('This round cannot be played.');
 const player=game.player[0],computer=game.computer[0];if(!player||!computer)throw Error('A deck is empty.');
 const diff=key==='rank'?computer[key]-player[key]:player[key]-computer[key];const winner=diff===0?'tie':diff>0?'player':'computer';
 const next={...game,player:game.player.slice(1),computer:game.computer.slice(1)};
 if(winner==='tie'){next.player.push(player);next.computer.push(computer);next.caller=game.caller==='player'?'computer':'player'}else{next[winner].push(player,computer);next.caller=winner}
 next.result={key,player,computer,winner,caller:game.caller,round:game.round};next.history=[next.result,...game.history].slice(0,5);
 if(!next.player.length||!next.computer.length||next.round>=100)next.finished=next.player.length===next.computer.length?'tie':next.player.length>next.computer.length?'player':'computer';
 return next;
}
export function nextRound(game){if(!game.result||game.finished)throw Error('Finish the current round first.');return{...game,round:game.round+1,result:null}}
export function shuffleDecks(game){if(!game.result||game.finished)throw Error('Shuffle between rounds.');return{...game,player:shuffle(game.player),computer:shuffle(game.computer)}}

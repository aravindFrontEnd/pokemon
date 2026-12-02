import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepare,deal,battle,nextRound,shuffleDecks,bestStat,STATS} from './dist/game.mjs';
const cards=prepare(JSON.parse(readFileSync(new URL('./dist/pokemon.json',import.meta.url))));
assert.equal(cards.length,1025);assert.equal(cards.find(c=>c.id===25).hp,35);
const ranked=[...cards].sort((a,b)=>b.total-a.total);assert.equal(ranked[0].rank,1);assert.ok(ranked.at(-1).rank>1);
for(const n of [10,15,20]){const game=deal(cards,n);assert.equal(game.player.length,n);assert.equal(game.computer.length,n);assert.equal(new Set([...game.player,...game.computer].map(p=>p.id)).size,n*2)}
assert.throws(()=>deal(cards,12));
const high={...cards[0],attack:100,rank:1},low={...cards[1],attack:10,rank:90};
const base={player:[high],computer:[low],round:1,caller:'player',result:null,finished:null,history:[]};
for(const key of ['attack','rank']){const win=battle(base,key);assert.equal(win.result.winner,'player');assert.equal(win.finished,'player');assert.equal(win.player.length,2);assert.throws(()=>battle(win,key))}
const tie=battle({...base,computer:[high]},'hp');assert.equal(tie.result.winner,'tie');assert.equal(tie.player.length,1);assert.equal(tie.caller,'computer');assert.equal(nextRound(tie).round,2);assert.equal(shuffleDecks(tie).computer.length,1);
assert.ok(STATS.some(s=>s[0]===bestStat(high,cards)));
for(let run=0;run<20;run++){let game=deal(cards,20);while(!game.finished){game=battle(game,bestStat(game[game.caller][0],cards));assert.equal(game.player.length+game.computer.length,40);assert.equal(new Set([...game.player,...game.computer].map(c=>c.id)).size,40);if(!game.finished)game=nextRound(game)}assert.ok(game.round<=100)}
console.log('Passed: deck sizes, unique deals, ranks, wins, ties, shuffle, turn changes, and 20 complete matches.');

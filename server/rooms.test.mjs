import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepare} from '../dist/game.mjs';
import {makeRoomService,view,createRoom} from './rooms.mjs';
import {memoryStore,redisStore} from './store.mjs';
const cards=prepare(JSON.parse(readFileSync(new URL('../dist/pokemon.json',import.meta.url),'utf8')));
const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64);
async function setup(){const store=memoryStore(),service=makeRoomService(store,cards);const host=await service({method:'POST',token:a,body:{action:'create',count:15}});const guest=await service({method:'POST',code:host.code,token:b,body:{action:'join'}});const start=await service({method:'POST',code:host.code,token:a,body:{action:'start',version:guest.version}});return{store,service,code:host.code,start}}
test('shared rooms hide unrevealed opponent cards and all deck order',async()=>{const {service,code,start}=await setup();const guest=await service({method:'GET',code,token:b});assert.equal(start.game.playerCount,15);assert.equal(guest.game.computerCount,15);assert.notEqual(start.game.card.id,guest.game.card.id);assert.equal(start.game.result,null);assert.equal(start.game.player,undefined);assert.equal(start.game.computer,undefined);assert.equal(start.tokens,undefined);assert.equal(guest.seat,1);assert.equal(guest.game.caller,'computer');await assert.rejects(service({method:'GET',code,token:c}),e=>e.status===403);await assert.rejects(service({method:'GET',code,token:''}),e=>e.status===401)});
test('only one guest claims the second seat, and the creator must deal',async()=>{const store=memoryStore(),service=makeRoomService(store,cards);const host=await service({method:'POST',token:a,body:{action:'create',count:10}});const joins=await Promise.allSettled([b,c].map(token=>service({method:'POST',code:host.code,token,body:{action:'join'}})));assert.equal(joins.filter(r=>r.status==='fulfilled').length,1);assert.equal(joins.filter(r=>r.status==='rejected').length,1);const index=joins.findIndex(r=>r.status==='fulfilled');await assert.rejects(service({method:'POST',code:host.code,token:[b,c][index],body:{action:'start',version:2}}),e=>e.status===403)});
test('turn checks and atomic versions stop duplicate stat calls',async()=>{const {service,code,start}=await setup();await assert.rejects(service({method:'POST',code,token:b,body:{action:'call',stat:'attack',version:start.version}}),e=>e.status===403);const results=await Promise.allSettled([1,2].map(()=>service({method:'POST',code,token:a,body:{action:'call',stat:'attack',version:start.version}})));assert.equal(results.filter(r=>r.status==='fulfilled').length,1);const host=await service({method:'GET',code,token:a}),guest=await service({method:'GET',code,token:b});assert.equal(host.game.result.player.id,guest.game.result.computer.id);assert.equal(host.game.result.computer.id,guest.game.result.player.id);assert.equal(host.game.playerCount+host.game.computerCount,30);assert.equal(host.game.round,1);assert.equal(host.game.history.length,1)});
test('countdown advances exactly once without ready clicks and preserves shuffling',async(t)=>{
 const {service,store,code,start}=await setup();let now=Date.now();t.mock.method(Date,'now',()=>now);
 let current=await service({method:'POST',code,token:a,body:{action:'call',stat:'rank',version:start.version}});
 assert.equal(current.nextRoundAt,now+5000);const before=await store.get(code);
 current=await service({method:'POST',code,token:b,body:{action:'shuffle',version:current.version}});
 assert.deepEqual((await store.get(code)).game.player,before.game.player);assert.equal(current.nextRoundAt,before.nextRoundAt);
 await assert.rejects(service({method:'POST',code,token:b,body:{action:'shuffle',version:current.version}}),e=>e.status===409);
 await assert.rejects(service({method:'POST',code,token:a,body:{action:'ready',version:current.version}}),e=>e.status===409);
 now+=4999;assert.equal((await service({method:'GET',code,token:b})).game.round,1);
 now++;const views=await Promise.all([a,b].map(token=>service({method:'GET',code,token})));
 for(const next of views){assert.equal(next.game.round,2);assert.equal(next.game.result,null);assert.equal(next.nextRoundAt,null);assert.equal(next.shuffled,false)}
 assert.equal((await store.get(code)).version,current.version+1);
});

test('validation, room expiry, leaving and rate limits',async()=>{const {service,code,start,store}=await setup();await assert.rejects(service({method:'GET',code:'../bad',token:a}),e=>e.status===400);await assert.rejects(service({method:'POST',token:a,body:{action:'create',count:9}}),e=>e.status===400);await assert.rejects(service({method:'POST',code,token:a,body:{action:'call',stat:'bogus',version:start.version}}),e=>e.status===400);const closed=await service({method:'POST',code,token:b,body:{action:'leave',version:start.version}});assert.equal(closed.phase,'closed');await assert.rejects(service({method:'POST',code,token:a,body:{action:'call',stat:'hp',version:closed.version}}),e=>e.status===410);const expired=createRoom(10,a,'ABC234');expired.expiresAt=1;await store.create('ABC234',expired);assert.equal(await store.get('ABC234'),null);for(let i=0;i<10;i++)await store.limit('test',true);await assert.rejects(store.limit('test',true),e=>e.status===429);assert.throws(()=>redisStore('',null),e=>e.status===503)});

test('profiles are sanitized and shown relative to each player',async()=>{
 const store=memoryStore(),service=makeRoomService(store,cards);
 const host=await service({method:'POST',token:a,body:{action:'create',count:10,profile:{name:' Aravind ',avatar:'star'}}});
 const guest=await service({method:'POST',code:host.code,token:b,body:{action:'join',profile:{name:'Friend',avatar:'leaf'}}});
 assert.deepEqual(guest.profiles,[{name:'Friend',avatar:'leaf'},{name:'Aravind',avatar:'star'}]);
 const synced=await service({method:'GET',code:host.code,token:a});assert.deepEqual(synced.profiles,[...guest.profiles].reverse());
 const fallback=await service({method:'POST',token:c,body:{action:'create',count:10,profile:{name:' '.repeat(30),avatar:'invalid'}}});
 assert.deepEqual(fallback.profiles[0],{name:'Player',avatar:'bolt'});
});

test('shared Auto/Manual mode cancels countdowns and manual next advances once',async(t)=>{
 const {service,store,code,start}=await setup();let now=Date.now();t.mock.method(Date,'now',()=>now);
 let current=await service({method:'POST',code,token:a,body:{action:'call',stat:'hp',version:start.version}});
 current=await service({method:'POST',code,token:b,body:{action:'pace',autoRounds:false,version:current.version}});
 assert.equal(current.autoRounds,false);assert.equal(current.nextRoundAt,null);
 now+=10000;const host=await service({method:'GET',code,token:a});assert.equal(host.game.round,1);assert.equal(host.autoRounds,false);
 const advances=await Promise.allSettled([a,b].map(token=>service({method:'POST',code,token,body:{action:'next',version:current.version}})));
 assert.equal(advances.filter(r=>r.status==='fulfilled').length,1);assert.equal((await store.get(code)).game.round,2);
 const room=await store.get(code),caller=room.game.caller==='player'?a:b;
 current=await service({method:'POST',code,token:caller,body:{action:'call',stat:'hp',version:room.version}});
 assert.equal(current.nextRoundAt,null);
 current=await service({method:'POST',code,token:a,body:{action:'pace',autoRounds:true,version:current.version}});
 assert.equal(current.nextRoundAt,now+5000);
 now+=1000;current=await service({method:'POST',code,token:b,body:{action:'pace',autoRounds:true,version:current.version}});
 assert.equal(current.nextRoundAt,now+4000);
 await assert.rejects(service({method:'POST',code,token:a,body:{action:'pace',autoRounds:'false',version:current.version}}),e=>e.status===400);
 now+=4000;assert.equal((await service({method:'GET',code,token:b})).game.round,3);
});

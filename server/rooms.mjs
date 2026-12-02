import {cleanProfile} from '../dist/profile.mjs';
import {createHash,randomInt} from 'node:crypto';
import {deal,battle,nextRound,shuffle} from '../dist/game.mjs';
export const TTL=86400;
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export class RoomError extends Error {constructor(status,message){super(message);this.status=status}}
const requireThat=(ok,status,message)=>{if(!ok)throw new RoomError(status,message)};
const hash=token=>createHash('sha256').update(token).digest('hex');
export function tokenHash(token){requireThat(typeof token==='string'&&/^[a-f0-9]{64}$/.test(token),401,'Your player session is missing. Create or join a room.');return hash(token)}
export function codeValue(code){requireThat(typeof code==='string'&&/^[A-Z2-9]{6}$/.test(code.toUpperCase().trim()),400,'Enter the six-character room code.');return code.toUpperCase().trim()}
const secureRandom=()=>randomInt(0,0x100000000)/0x100000000;
function seatFor(room,token){const seat=room.tokens.indexOf(tokenHash(token));requireThat(seat>=0,403,'This player session does not belong to this room.');return seat}
function relative(side,seat){if(side==='tie'||side===null)return side;return (side==='player'?0:1)===seat?'player':'computer'}
function resultFor(result,seat){if(!result)return null;return{key:result.key,round:result.round,player:seat===0?result.player:result.computer,computer:seat===0?result.computer:result.player,winner:relative(result.winner,seat),caller:relative(result.caller,seat)}}
export function view(room,token){const seat=seatFor(room,token),game=room.game;return{code:room.code,version:room.version,seat,autoRounds:room.autoRounds!==false,profiles:[room.profiles?.[seat]||cleanProfile(),room.profiles?.[1-seat]||cleanProfile()],phase:room.phase,count:room.count,joined:!!room.tokens[1],ready:room.ready[seat],opponentReady:room.ready[1-seat],shuffled:room.shuffled[seat],expiresAt:room.expiresAt,nextRoundAt:room.nextRoundAt??null,serverNow:Date.now(),game:game?{round:game.round,caller:relative(game.caller,seat),finished:relative(game.finished,seat),result:resultFor(game.result,seat),history:game.history.map(r=>resultFor(r,seat)),playerCount:game[seat===0?'player':'computer'].length,computerCount:game[seat===0?'computer':'player'].length,card:game.result?(seat===0?game.result.player:game.result.computer):game[seat===0?'player':'computer'][0]||null}:null}}
export function createRoom(count,token,code,profile){requireThat([10,15,20].includes(count),400,'Choose 10, 15, or 20 cards.');return{code,count,version:1,phase:'waiting',autoRounds:true,tokens:[tokenHash(token),null],profiles:[cleanProfile(profile),null],game:null,ready:[false,false],shuffled:[false,false],expiresAt:Date.now()+TTL*1000}}
export function changeRoom(room,token,action,input,cards){
 const next=structuredClone(room);
 if(action==='join'){
  const digest=tokenHash(token);if(next.tokens.includes(digest))return next;
  requireThat(next.phase==='waiting'&&!next.tokens[1],409,'That room is full or has already started.');next.tokens[1]=digest;next.profiles??=[cleanProfile(),null];next.profiles[1]=cleanProfile(input.profile);
 }else{
  const seat=seatFor(next,token),side=seat===0?'player':'computer';
  requireThat(next.phase!=='closed',410,'A player left this room. Create a new room to play again.');
  requireThat(action==='leave'||(Number.isInteger(input.version)&&input.version===next.version),409,'The room changed. Syncing the latest round…');
  if(action==='start'){
   requireThat(seat===0,403,'Only the room creator can deal.');requireThat(next.tokens[1],409,'Wait for your friend to join.');requireThat(!next.game||next.game.finished,409,'Finish this match before dealing again.');next.game=deal(cards,next.count,secureRandom);next.phase='playing';next.nextRoundAt=null;next.ready=[false,false];next.shuffled=[false,false];
  }else if(action==='call'){
   requireThat(next.game&&next.phase==='playing'&&!next.game.result&&!next.game.finished,409,'There is no stat to call right now.');requireThat(next.game.caller===side,403,'It is your opponent’s turn to call.');requireThat(['hp','attack','defense','speed','weight','rank'].includes(input.stat),400,'Choose a stat from your card.');next.game=battle(next.game,input.stat);next.nextRoundAt=next.game.finished||next.autoRounds===false?null:Date.now()+5000;
  }else if(action==='pace'){
   requireThat(typeof input.autoRounds==='boolean',400,'Choose Auto or Manual rounds.');
   if(next.autoRounds!==input.autoRounds){next.autoRounds=input.autoRounds;next.nextRoundAt=input.autoRounds&&next.game?.result&&!next.game.finished?Date.now()+5000:null}
  }else if(action==='next'){
   requireThat(next.autoRounds===false&&next.game?.result&&!next.game.finished,409,'Finish the round in Manual mode first.');
   next.game=nextRound(next.game);next.nextRoundAt=null;next.ready=[false,false];next.shuffled=[false,false];
  }else if(action==='ready'){
   throw new RoomError(409,'The next round starts automatically after the countdown.');
  }else if(action==='shuffle'){
   requireThat(next.game?.result&&!next.game.finished&&!next.ready[seat]&&!next.shuffled[seat],409,'Shuffle once between rounds, before you are ready.');next.game[side]=shuffle(next.game[side],secureRandom);next.shuffled[seat]=true;
  }else if(action==='leave'){next.phase='closed';next.nextRoundAt=null}
  else throw new RoomError(400,'Unknown room action.');
 }
 next.version++;next.expiresAt=Date.now()+TTL*1000;return next;
}
export function makeRoomService(store,cards){return async function roomService({method,code,token,body={}}){
 if(method==='POST'&&body.action==='create'){
  for(let i=0;i<5;i++){const roomCode=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('');const room=createRoom(body.count,token,roomCode,body.profile);if(await store.create(roomCode,room))return view(room,token)}throw new RoomError(503,'Could not create a room. Please try again.');
 }
 code=codeValue(code);let room=await store.get(code);requireThat(room,404,'Room not found or expired. Check the code or create a new room.');
 if(method!=='POST'||body.action!=='join')seatFor(room,token);
 if(room.phase==='playing'&&room.game?.result&&!room.game.finished&&room.nextRoundAt&&Date.now()>=room.nextRoundAt){
  const advanced=structuredClone(room);advanced.game=nextRound(advanced.game);advanced.nextRoundAt=null;advanced.ready=[false,false];advanced.shuffled=[false,false];advanced.version++;advanced.expiresAt=Date.now()+TTL*1000;
  if(await store.compareAndSet(code,room.version,advanced))room=advanced;
  else {room=await store.get(code);requireThat(room,404,'Room not found or expired.');}
 }
 if(method==='GET')return view(room,token);
 requireThat(method==='POST',405,'Use GET or POST.');
 const next=changeRoom(room,token,body.action,body,cards);
 if(!await store.compareAndSet(code,room.version,next))throw new RoomError(409,'The room changed. Syncing the latest round…');return view(next,token);
}}

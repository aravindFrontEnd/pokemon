import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {prepare} from '../dist/game.mjs';
import {makeRoomService,RoomError} from '../server/rooms.mjs';
import {redisStore} from '../server/store.mjs';
const cards=prepare(JSON.parse(readFileSync(new URL('../dist/pokemon.json',import.meta.url),'utf8')));
export function createHandler(store){const service=makeRoomService(store,cards);return async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('X-Content-Type-Options','nosniff');
 const send=(status,data)=>{res.statusCode=status;res.end(JSON.stringify(data))};
 try{
  const url=new URL(req.url,'http://local');
  if(url.searchParams.get('health')==='1'&&req.method==='GET'){try{const healthy=await store.health();send(healthy?200:503,{configured:true,connected:healthy})}catch{send(503,{configured:true,connected:false})}return}
  if(!['GET','POST'].includes(req.method)){res.setHeader('Allow','GET, POST');throw new RoomError(405,'Use GET or POST.')}
  if(req.method==='POST'){
   const origin=req.headers.origin;if(origin&&new URL(origin).host!==req.headers.host)throw new RoomError(403,'Open the game on the same website to play.');
   if(!req.headers['content-type']?.includes('application/json'))throw new RoomError(415,'Send JSON to the room server.');
  }
  const body=req.body===undefined?{}:req.body;if(!body||typeof body!=='object'||Array.isArray(body)||JSON.stringify(body).length>2048)throw new RoomError(400,'Invalid room request.');
  const identity=createHash('sha256').update(String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0]).digest('hex');await store.limit(identity,req.method==='POST'&&body.action==='create');
  const token=String(req.headers.authorization||'').replace(/^Bearer /,'');const result=await service({method:req.method,code:body.code||url.searchParams.get('code'),token,body});send(200,result);
 }catch(error){send(error instanceof RoomError?error.status:500,{error:error instanceof RoomError?error.message:'The room request failed. Try again.'})}
}}
let handler;
export default async function roomHandler(req,res){
 if(!process.env.UPSTASH_REDIS_REST_URL||!process.env.UPSTASH_REDIS_REST_TOKEN){res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.statusCode=req.url.includes('health=1')?200:503;res.end(JSON.stringify(req.url.includes('health=1')?{configured:false}:{error:'Online rooms need Redis configuration on the server. You can still play against the computer.'}));return}
 try{handler||=createHandler(redisStore(process.env.UPSTASH_REDIS_REST_URL,process.env.UPSTASH_REDIS_REST_TOKEN));return await handler(req,res)}catch{res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.statusCode=503;res.end(JSON.stringify({configured:true,connected:false,error:'Invalid or unavailable Redis configuration.'}))}
}

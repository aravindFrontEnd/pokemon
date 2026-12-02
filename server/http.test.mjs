import test from 'node:test';
import assert from 'node:assert/strict';
import productionHandler,{createHandler} from '../api/room.mjs';
import {memoryStore} from './store.mjs';
function response(){return{headers:{},setHeader(k,v){this.headers[k]=v},end(body){this.body=JSON.parse(body)}}}
test('HTTP boundary rejects bad origins, types and methods; tokens stay out of responses',async()=>{const handler=createHandler(memoryStore());for(const [req,status]of [[{method:'DELETE',headers:{}},405],[{method:'POST',headers:{host:'game.example',origin:'https://attacker.example','content-type':'application/json'}},403],[{method:'POST',headers:{host:'game.example','content-type':'text/plain'}},415]]){const res=response();await handler({url:'/api/room',body:{},...req},res);assert.equal(res.statusCode,status);assert.equal(res.headers['Cache-Control'],'no-store')}
const res=response();await handler({url:'/api/room',method:'POST',headers:{host:'game.example',origin:'https://game.example','content-type':'application/json',authorization:'Bearer '+'a'.repeat(64)},body:{action:'create',count:20}},res);assert.equal(res.statusCode,200);assert.equal(res.body.count,20);assert.equal(res.body.tokens,undefined);assert.equal(JSON.stringify(res.body).includes('a'.repeat(64)),false)});

test('production never uses in-memory rooms when Redis is not configured',async()=>{
 const savedUrl=process.env.UPSTASH_REDIS_REST_URL,savedToken=process.env.UPSTASH_REDIS_REST_TOKEN;
 delete process.env.UPSTASH_REDIS_REST_URL;delete process.env.UPSTASH_REDIS_REST_TOKEN;
 try{const health=response();await productionHandler({url:'/api/room?health=1',method:'GET'},health);assert.deepEqual(health.body,{configured:false});const room=response();await productionHandler({url:'/api/room',method:'POST'},room);assert.equal(room.statusCode,503)}finally{if(savedUrl!==undefined)process.env.UPSTASH_REDIS_REST_URL=savedUrl;if(savedToken!==undefined)process.env.UPSTASH_REDIS_REST_TOKEN=savedToken}
});

test('health distinguishes reachable storage from configured but unreachable storage',async()=>{
 for(const connected of [true,false]){const store=memoryStore();store.health=async()=>{if(!connected)throw Error('offline');return true};const res=response();await createHandler(store)({url:'/api/room?health=1',method:'GET'},res);assert.equal(res.statusCode,connected?200:503);assert.deepEqual(res.body,{configured:true,connected})}
});

import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import productionHandler,{createHandler} from '../api/room.mjs';
import {memoryStore} from './store.mjs';
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const configured=process.env.UPSTASH_REDIS_REST_URL&&process.env.UPSTASH_REDIS_REST_TOKEN;
const handler=configured?productionHandler:createHandler(memoryStore());
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.m4a':'audio/mp4','.ttf':'font/ttf','.woff2':'font/woff2'};
createServer(async(req,res)=>{try{const url=new URL(req.url,'http://local');if(url.pathname==='/api/room'){
 let body='';for await(const chunk of req){body+=chunk;if(body.length>2048){res.writeHead(413);res.end();return}}try{req.body=body?JSON.parse(body):{}}catch{res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Invalid JSON'}));return}await handler(req,res);return}
 const pathname=decodeURIComponent(url.pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root)){res.writeHead(403);res.end();return}const data=await readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(data);
}catch{res.writeHead(404);res.end('Not found')}}).listen(Number(process.env.PORT)||4173,'127.0.0.1',()=>console.log(`Local: http://127.0.0.1:${Number(process.env.PORT)||4173}\nRooms: ${configured?'shared Redis':'local memory (resets when server stops)'}`));

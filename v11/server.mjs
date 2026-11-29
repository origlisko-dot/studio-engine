import {createServer} from 'node:http';import {readFile,stat,realpath} from 'node:fs/promises';import {resolve,extname,sep} from 'node:path';import {fileURLToPath} from 'node:url';import {inventory,ollama,requireModel} from './core/gateway.mjs';import {execute} from './core/pipeline.mjs';
import {homedir} from 'node:os';
import {createMemory} from '../v12/autonomous-memory.mjs';
import {engineTools} from '../v12/autonomous-tools.mjs';
import {createAutonomous} from '../v12/autonomous-service.mjs';
import {createAgentService} from '../v12/agent-core.mjs';
const root=resolve(fileURLToPath(new URL('..',import.meta.url))),host='127.0.0.1';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.txt':'text/plain; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary','.woff2':'font/woff2'};
function reply(res,code,data){res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(data))}
async function body(req){let n=0,parts=[];for await(const c of req){n+=c.length;if(n>12_000_000)throw Error('Request too large');parts.push(c)}return JSON.parse(Buffer.concat(parts).toString('utf8'))}
export function makeServer({port=8000,request=ollama,memoryDir=resolve(homedir(),'.form-studio','v12.5')}={}){let busy=false;const agents=createAgentService({request,verifyModel:tag=>requireModel(tag,'completion',request)});const autonomous=createAutonomous({request,verifyModel:tag=>requireModel(tag,'completion',request),memory:createMemory(memoryDir),engineTools});const active=()=>busy||agents.status()?.status==='running'||autonomous.status()?.status==='running';const origin='http://'+host+':'+port;
 return createServer(async(req,res)=>{try{
 if(req.headers.host!==host+':'+port)return reply(res,403,{error:'Invalid host'});
 const u=new URL(req.url,origin);if(u.origin!==origin)return reply(res,403,{error:'Invalid URL'});
 if(u.pathname==='/api/v11/models'&&req.method==='GET'){try{return reply(res,200,{available:true,models:await inventory(request)})}catch(e){return reply(res,503,{available:false,error:'Ollama not available: '+e.message})}}
 if(u.pathname==='/api/v11/run'&&req.method==='POST'){
 if(req.headers.origin!==origin||!req.headers['content-type']?.startsWith('application/json'))return reply(res,403,{error:'Same-origin JSON required'});
 if(active())return reply(res,409,{error:'A creative run is already active'});
 busy=true;try{return reply(res,200,await execute(await body(req),request))}catch(e){return reply(res,422,{error:e.message})}finally{busy=false}}
 if(u.pathname==='/api/v12/resources'&&req.method==='GET')return reply(res,200,agents.resources());
 if(u.pathname==='/api/v12/workflow'&&req.method==='GET')return reply(res,200,{job:agents.status()});
 if(u.pathname==='/api/v12/workflow'&&req.method==='POST'){
 if(req.headers.origin!==origin||!req.headers['content-type']?.startsWith('application/json'))return reply(res,403,{error:'Same-origin JSON required'});
 if(active())return reply(res,409,{error:'A local run is already active'});
 busy=true;try{const input=await body(req);if(input?.consent!==true)return reply(res,422,{error:'Explicit local execution consent required'});return reply(res,202,{job:agents.start(input)})}catch(e){return reply(res,422,{error:e.message})}finally{busy=false}}
 if(u.pathname==='/api/v12/autonomous'&&req.method==='GET')return reply(res,200,{job:autonomous.status()});
 if(u.pathname==='/api/v12/memory'&&req.method==='GET')return reply(res,200,{entries:await autonomous.list()});
 if(['/api/v12/autonomous','/api/v12/memory/approve','/api/v12/memory/remove'].includes(u.pathname)&&req.method==='POST'){
 if(req.headers.origin!==origin||!req.headers['content-type']?.startsWith('application/json'))return reply(res,403,{error:'Same-origin JSON required'});
 if(active())return reply(res,409,{error:'A local run is already active'});
 busy=true;try{const input=await body(req);if(u.pathname==='/api/v12/autonomous')return reply(res,202,{job:autonomous.start(input)});if(u.pathname.endsWith('/approve'))return reply(res,200,{entry:await autonomous.approve(input)});await autonomous.remove(input);return reply(res,200,{removed:true})}catch(e){return reply(res,422,{error:String(e.message??e).slice(0,300)})}finally{busy=false}}
 if(req.method!=='GET'&&req.method!=='HEAD')return reply(res,405,{error:'Method prohibited'});
 let p=decodeURIComponent(u.pathname);if(p==='/')p='/v11/index.html';if(p.endsWith('/'))p+='index.html';
 if(!/^\/(?:index\.html|v(?:[1-9]|10|11|12)\/[a-zA-Z0-9_./-]+|node_modules\/three\/[a-zA-Z0-9_./-]+)$/.test(p)||p.split('/').some(x=>x==='..'||x.startsWith('.'))||!Object.hasOwn(mime,extname(p)))return reply(res,404,{error:'Not found'});
 const f=await realpath(resolve(root,'.'+p));if(!f.startsWith(root+sep)||(await stat(f)).size>20_000_000)return reply(res,404,{error:'Not found'});
 res.writeHead(200,{'content-type':mime[extname(p)],'cache-control':'no-store','x-content-type-options':'nosniff'});res.end(req.method==='HEAD'?undefined:await readFile(f));
 }catch(e){if(!res.headersSent)reply(res,e.code==='ENOENT'?404:400,{error:e.code==='ENOENT'?'Not found':'Request failed'});else res.end()}})
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){const port=Number(process.env.FORM_PORT??8000);if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid port');makeServer({port}).listen(port,host,()=>console.log('FORM AI Studio: http://'+host+':'+port+'/v11/index.html'))}

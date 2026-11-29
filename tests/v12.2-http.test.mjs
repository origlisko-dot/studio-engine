import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {makeServer} from '../v11/server.mjs';
test('V12 HTTP resources, consent, model validation, shared run lock and legacy route',async()=>{
 const port=18992,base='http://127.0.0.1:'+port;let release,entered;const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r);
 const request=async(path,p)=>{if(path==='/api/tags')return {models:[{name:'fixture-local',size:1}]};if(path==='/api/show')return {capabilities:['completion']};if(path==='/api/chat'){entered();await gate;return {message:{content:'Synthetic test response'}}}throw Error('Unexpected endpoint')};
 const server=makeServer({port,request});server.listen(port,'127.0.0.1');await once(server,'listening');
 const get=path=>fetch(base+path);const post=(path,p,origin=base)=>fetch(base+path,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(p)});
 const input={brief:'test only',model:'fixture-local',nodes:[{id:'a',name:'A',prompt:'Answer',deps:[]}],consent:true};
 try{
  assert.equal((await get('/v12/index.html')).status,200);assert.equal((await get('/v12/agents.html')).status,200);assert.equal((await get('/v11/index.html')).status,200);
  const resource=await (await get('/api/v12/resources')).json();assert(resource.host.memory.totalBytes>0);assert(resource.process.rssBytes>0);
  assert.equal((await post('/api/v12/workflow',input,'https://not-local.example')).status,403);
  assert.equal((await post('/api/v12/workflow',{...input,consent:false})).status,422);
  assert.equal((await post('/api/v12/workflow',{...input,nodes:[{...input.nodes[0],deps:['a']}]})).status,422);
  assert.equal((await post('/api/v12/workflow',input)).status,202);
  await Promise.race([started,new Promise((_,reject)=>setTimeout(()=>reject(Error('Model not reached')),2000))]);
  assert.equal((await post('/api/v12/workflow',input)).status,409);
  assert.equal((await post('/api/v11/run',{})).status,409);
  release();let job;for(let i=0;i<40;i++){job=(await (await get('/api/v12/workflow')).json()).job;if(job.status!=='running')break;await new Promise(r=>setTimeout(r,25))}
  assert.equal(job.status,'completed');assert.equal(job.nodes[0].output,'Synthetic test response');assert.equal(job.requiresHumanReview,true);
  assert.equal((await get('/api/v11/models')).status,200);assert.equal((await get('/.git/config')).status,404);
 }finally{release();await new Promise(r=>server.close(r))}
});

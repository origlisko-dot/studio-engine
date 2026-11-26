// Loopback-only Ollama transport. No pulls, cloud API keys, or arbitrary endpoints.
const endpoint='http://127.0.0.1:11434';
export const validTag=s=>typeof s==='string'&&/^[a-zA-Z0-9_.:/-]{1,120}$/.test(s)&&!s.includes('..')&&!s.includes('://')&&!/cloud/i.test(s);
export async function ollama(path,payload,{fetcher=fetch,timeout=120000}={}){
 if(!['/api/tags','/api/show','/api/chat','/api/embed'].includes(path))throw Error('Endpoint prohibited');
 const r=await fetcher(endpoint+path,{method:path==='/api/tags'?'GET':'POST',redirect:'error',headers:{'Content-Type':'application/json'},...(path==='/api/tags'?{}:{body:JSON.stringify(payload)}),signal:AbortSignal.timeout(timeout)});
 if(!r.ok)throw Error('Ollama HTTP '+r.status);if(!r.body)throw Error('Empty response');
 const reader=r.body.getReader();let length=0;const parts=[];try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>8_000_000)throw Error('Model response exceeds 8 MB');parts.push(value)}}finally{await reader.cancel().catch(()=>{})}
 const b=new Uint8Array(length);let n=0;for(const p of parts){b.set(p,n);n+=p.length}return JSON.parse(new TextDecoder().decode(b));
}
export async function inventory(request=ollama){const r=await request('/api/tags');if(!Array.isArray(r.models)||r.models.length>500)throw Error('Invalid model inventory');return r.models.filter(m=>validTag(m.name)&&!m.remote_host&&!m.remote_model&&!m.details?.remote_host&&!m.details?.remote_model).map(m=>({name:m.name,digest:typeof m.digest==='string'?m.digest:'',size:Number.isFinite(m.size)?m.size:0}))}
export async function requireModel(tag,cap,request=ollama){if(!validTag(tag))throw Error('Select an installed local model tag');const m=(await inventory(request)).find(m=>m.name===tag);if(!m)throw Error('Model not installed locally: '+tag);const show=await request('/api/show',{model:tag});if(show.remote_host||show.remote_model||show.details?.remote_host||show.details?.remote_model||typeof show.modelfile==='string'&&/^FROM\s+.*cloud/im.test(show.modelfile))throw Error('Remote model refused');if(!Array.isArray(show.capabilities)||!show.capabilities.includes(cap))throw Error('Model lacks declared capability: '+cap);return m}

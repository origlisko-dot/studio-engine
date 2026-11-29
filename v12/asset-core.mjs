export const MAX_BYTES=5*1024*1024;
const JSON_CHUNK=0x4e4f534a,BIN_CHUNK=0x004e4942;
const allowed=new Set(['KHR_materials_unlit','KHR_texture_transform']);
const fail=s=>{throw Error(s)};
const isInt=(n,min=0,max=MAX_BYTES)=>Number.isInteger(n)&&n>=min&&n<=max;
const clone=o=>JSON.parse(JSON.stringify(o));
export function parseAsset(input){
 const b=input instanceof Uint8Array?input:new Uint8Array(input);
 if(!b.length||b.length>MAX_BYTES)fail('Asset must be 1–5 MiB or smaller');
 let json,bin=null,format='gltf';const d=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(b.length>=4&&d.getUint32(0,true)===0x46546c67){
  format='glb';if(b.length<20||d.getUint32(4,true)!==2||d.getUint32(8,true)!==b.length)fail('Invalid GLB header');
  let p=12;while(p<b.length){if(p+8>b.length)fail('Truncated chunk');const len=d.getUint32(p,true),type=d.getUint32(p+4,true);p+=8;if(len%4||p+len>b.length)fail('Invalid chunk length');if(type===JSON_CHUNK&&!json&&p===20)json=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b.subarray(p,p+len)));else if(type===BIN_CHUNK&&json&&!bin)bin=b.slice(p,p+len);else fail('Unexpected GLB chunk');p+=len}
 }else json=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
 validateAsset(json,bin);return {format,json,bin};
}
function dataLength(uri,kind){
 if(typeof uri!=='string'||uri.length>MAX_BYTES*1.4)fail('Invalid embedded resource');
 const m=/^data:([^;,]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(uri);
 const types=kind==='image'?['image/png','image/jpeg','image/webp']:['application/octet-stream','application/gltf-buffer'];
 if(!m||!types.includes(m[1])||m[2].length%4!==0)fail('External or unsupported resource');
 return m[2].length/4*3-(m[2].endsWith('==')?2:m[2].endsWith('=')?1:0);
}
export function validateAsset(j,bin=null){
 if(!j||j.asset?.version!=='2.0'||j.asset.minVersion&&j.asset.minVersion!=='2.0')fail('Only glTF 2.0 is supported');
 for(const k of ['extensionsUsed','extensionsRequired'])if(j[k]!=null&&(!Array.isArray(j[k])||j[k].some(x=>!allowed.has(x))))fail('Unsupported glTF extension');
 let examined=0;const walk=(x,depth=0)=>{if(depth>70||++examined>200000)fail('JSON complexity exceeds limit');if(x&&typeof x==='object'){if(x.extensions&&Object.keys(x.extensions).some(k=>!allowed.has(k)))fail('Unsupported extension');for(const v of Object.values(x))walk(v,depth+1)}};walk(j);
 const arr=(k,max)=>{const a=j[k]??[];if(!Array.isArray(a)||a.length>max)fail('Invalid '+k);return a};
 const buffers=arr('buffers',32),views=arr('bufferViews',3000),access=arr('accessors',3000),images=arr('images',32),nodes=arr('nodes',1000),meshes=arr('meshes',300),materials=arr('materials',300),scenes=arr('scenes',32);arr('animations',100);arr('skins',64);arr('textures',64);
 let sum=0;buffers.forEach((x,i)=>{if(!x||!isInt(x.byteLength,1))fail('Invalid buffer');sum+=x.byteLength;if(x.uri!=null){if(dataLength(x.uri,'buffer')<x.byteLength)fail('Truncated buffer')}else if(i!==0||!bin||bin.length<x.byteLength||bin.length-x.byteLength>3)fail('Missing embedded BIN')});if(sum>MAX_BYTES||bin&&(!buffers[0]||buffers[0].uri!=null))fail('Invalid binary budget');
 views.forEach(x=>{if(!x||!isInt(x.buffer,0,buffers.length-1)||!isInt(x.byteOffset??0)||!isInt(x.byteLength,1)||(x.byteOffset??0)+x.byteLength>buffers[x.buffer].byteLength)fail('Invalid buffer view')});
 let count=0;access.forEach(x=>{if(!x||!isInt(x.count,1,1000000)||x.bufferView!=null&&!isInt(x.bufferView,0,views.length-1))fail('Invalid accessor');count+=x.count});if(count>3000000)fail('Accessor budget exceeded');
 images.forEach(x=>{if(!x||x.uri!=null&&x.bufferView!=null)fail('Invalid image');if(x.uri!=null)dataLength(x.uri,'image');else if(!isInt(x.bufferView,0,views.length-1)||!['image/png','image/jpeg','image/webp'].includes(x.mimeType))fail('Invalid embedded image')});
 let primitives=0;meshes.forEach(m=>{if(!m||!Array.isArray(m.primitives)||!m.primitives.length)fail('Invalid mesh');for(const p of m.primitives){if(!p?.attributes||!isInt(p.attributes.POSITION,0,access.length-1)||p.material!=null&&!isInt(p.material,0,materials.length-1))fail('Invalid primitive');if(++primitives>1000)fail('Primitive budget exceeded')}});
 if(!meshes.length||!scenes.length)fail('Model has no mesh or scene');
 const visited=new Set(),active=new Set(),parents=new Set();function visit(i){if(!isInt(i,0,nodes.length-1)||active.has(i))fail('Invalid node graph');if(visited.has(i))return;const n=nodes[i];if(!n||n.mesh!=null&&!isInt(n.mesh,0,meshes.length-1)||n.children!=null&&!Array.isArray(n.children))fail('Invalid node');active.add(i);for(const child of n.children??[]){if(parents.has(child))fail('Node has multiple parents');parents.add(child);visit(child)}active.delete(i);visited.add(i)}
 nodes.forEach((_,i)=>visit(i));for(const sc of scenes){if(!Array.isArray(sc.nodes)||sc.nodes.some(i=>!isInt(i,0,nodes.length-1)))fail('Invalid scene roots')}if(j.scene!=null&&!isInt(j.scene,0,scenes.length-1))fail('Invalid default scene');return j;
}
export function patchMaterial(asset,index,{color,metallic,roughness}){
 const j=clone(asset.json);if(!/^#[0-9a-f]{6}$/i.test(color)||![metallic,roughness].every(x=>Number.isFinite(x)&&x>=0&&x<=1))fail('Invalid material settings');
 if(!j.materials?.length){j.materials=[{name:'FORM material'}];for(const m of j.meshes)for(const p of m.primitives)if(p.material==null)p.material=0}
 if(!isInt(index,0,j.materials.length-1))fail('Invalid material index');
 const m=j.materials[index];const old=m.pbrMetallicRoughness??{};const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 m.pbrMetallicRoughness={...old,baseColorFactor:[...rgb,old.baseColorFactor?.[3]??1],metallicFactor:metallic,roughnessFactor:roughness};validateAsset(j,asset.bin);return {...asset,json:j};
}
export function exportAsset(a){
 validateAsset(a.json,a.bin);const raw=new TextEncoder().encode(JSON.stringify(a.json));if(a.format==='gltf'){if(a.bin)fail('GLTF cannot contain a raw BIN');if(raw.length>MAX_BYTES)fail('Output exceeds limit');return raw}
 if(a.format!=='glb')fail('Invalid format');const padded=(raw.length+3)&~3,bn=a.bin?.length??0,total=20+padded+(a.bin?8+bn:0);if(total>MAX_BYTES)fail('Output exceeds limit');
 const out=new Uint8Array(total),d=new DataView(out.buffer);d.setUint32(0,0x46546c67,true);d.setUint32(4,2,true);d.setUint32(8,total,true);d.setUint32(12,padded,true);d.setUint32(16,JSON_CHUNK,true);out.fill(32,20,20+padded);out.set(raw,20);
 if(a.bin){const off=20+padded;d.setUint32(off,bn,true);d.setUint32(off+4,BIN_CHUNK,true);out.set(a.bin,off+8)}return out;
}
export function describeAsset(a){const j=a.json;return {format:a.format,meshes:j.meshes.length,nodes:(j.nodes??[]).length,materials:(j.materials??[]).length,animations:(j.animations??[]).length,cameras:(j.cameras??[]).length,images:(j.images??[]).length}}

export function createSample(){
 const pos=[],norm=[],idx=[];const faces=[[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,1,0],[0,0,-1]],[[0,1,0],[0,0,1],[1,0,0]],[[0,-1,0],[0,0,1],[-1,0,0]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]];
 for(const [n,u,v] of faces){const i=pos.length/3;for(const [s,t] of [[-1,-1],[1,-1],[1,1],[-1,1]]){pos.push(...n.map((a,k)=>a*.65+(s*u[k]+t*v[k])*.65));norm.push(...n)}idx.push(i,i+1,i+2,i,i+2,i+3)}
 const chunks=[new Float32Array(pos),new Float32Array(norm),new Uint16Array(idx),new Float32Array([0,2,4]),new Float32Array([0,0,0,1,0,1,0,0,0,0,0,-1])];const views=[];let size=0;for(const a of chunks){views.push({buffer:0,byteOffset:size,byteLength:a.byteLength});size+=a.byteLength}const bin=new Uint8Array(size);chunks.forEach((a,i)=>bin.set(new Uint8Array(a.buffer),views[i].byteOffset));
 const json={asset:{version:'2.0',generator:'FORM procedural sample'},buffers:[{byteLength:size}],bufferViews:views,accessors:[{bufferView:0,componentType:5126,count:24,type:'VEC3',min:[-.65,-.65,-.65],max:[.65,.65,.65]},{bufferView:1,componentType:5126,count:24,type:'VEC3'},{bufferView:2,componentType:5123,count:36,type:'SCALAR'},{bufferView:3,componentType:5126,count:3,type:'SCALAR',min:[0],max:[4]},{bufferView:4,componentType:5126,count:3,type:'VEC4'}],materials:[{name:'Studio sample',pbrMetallicRoughness:{baseColorFactor:[.12,.42,.45,1],metallicFactor:.4,roughnessFactor:.3}}],meshes:[{name:'Procedural cube',primitives:[{attributes:{POSITION:0,NORMAL:1},indices:2,material:0}]}],nodes:[{mesh:0,name:'Sample'}],scenes:[{nodes:[0]}],scene:0,animations:[{name:'Sample rotation',samplers:[{input:3,output:4,interpolation:'LINEAR'}],channels:[{sampler:0,target:{node:0,path:'rotation'}}]}]};return {format:'glb',json,bin};
}

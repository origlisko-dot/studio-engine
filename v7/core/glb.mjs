// Deliberately restricted static GLB and embedded PNG intake, not a general-purpose security validator.
export const budgets=Object.freeze({bytes:5*1024*1024,triangles:100000,nodes:128,accessors:256});
const fail=m=>{throw Error(m)},int=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export function inspectGLB(buffer){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<20||buffer.byteLength>budgets.bytes)fail('GLB size must be 20 bytes–5 MiB');
 const v=new DataView(buffer);if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==buffer.byteLength)fail('Invalid GLB 2 header');
 let at=12,json,bin=0,binStart=0;while(at<buffer.byteLength){if(at+8>buffer.byteLength)fail('Truncated chunk');const n=v.getUint32(at,true),type=v.getUint32(at+4,true);at+=8;if(n%4||at+n>buffer.byteLength)fail('Invalid chunk length');if(type===0x4e4f534a&&!json&&at===20){json=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(buffer,at,n)))}else if(type===0x004e4942&&json&&!bin){bin=n;binStart=at}else fail('Unsupported chunk');at+=n}
 if(!json||json.asset?.version!=='2.0'||!bin)fail('Missing asset data');
 const allowed=new Set(['KHR_materials_clearcoat','KHR_materials_transmission','KHR_materials_ior','KHR_materials_volume','KHR_materials_specular','KHR_materials_iridescence','KHR_materials_sheen','KHR_materials_emissive_strength','KHR_materials_unlit']);
 for(const e of [...(json.extensionsUsed??[]),...(json.extensionsRequired??[])])if(!allowed.has(e))fail('Unsupported extension: '+e);
 // No external/data URI; bounded embedded PNG only.
 const stack=[json];while(stack.length){const x=stack.pop();if(!x||typeof x!=='object')continue;for(const [k,y] of Object.entries(x)){if(k==='uri')fail('External or data URI prohibited');if(k==='extensions'&&y&&Object.keys(y).some(e=>!allowed.has(e)))fail('Unknown extension');if(y&&typeof y==='object')stack.push(y)}}
 for(const k of ['skins','animations','cameras'])if(json[k]?.length)fail('Unsupported static asset feature: '+k);
 const buffers=json.buffers??[],views=json.bufferViews??[],acc=json.accessors??[],nodes=json.nodes??[],meshes=json.meshes??[],scenes=json.scenes??[];
 if(buffers.length!==1||!int(buffers[0].byteLength,1,bin)||bin-buffers[0].byteLength>3||!int(nodes.length,1,budgets.nodes)||!int(acc.length,1,budgets.accessors)||!int(views.length,1,256)||!int(meshes.length,1,128)||!int(scenes.length,1,16))fail('Asset structure or budget exceeded');
 for(const b of views){const start=b.byteOffset??0;if(b.buffer!==0||!int(start)||!int(b.byteLength,1)||start+b.byteLength>buffers[0].byteLength||b.byteStride!==undefined&&!int(b.byteStride,4,252))fail('Invalid buffer view')}
 // Accept only embedded PNG images; bound decoded pixel count before decoding.
 const images=json.images??[],textures=json.textures??[],samplers=json.samplers??[];
 if(!Array.isArray(images)||!Array.isArray(textures)||!Array.isArray(samplers)||images.length>8||textures.length>16||samplers.length>16)fail('Texture budget exceeded');
 let pixels=0;
 for(const image of images){
  const b=views[image.bufferView];if(image.mimeType!=='image/png'||!b||b.byteStride!==undefined||b.byteLength<33)fail('Only embedded PNG textures supported');
  const start=binStart+(b.byteOffset??0),end=start+b.byteLength;
  if(v.getUint32(start)!==0x89504e47||v.getUint32(start+4)!==0x0d0a1a0a||v.getUint32(start+8)!==13||v.getUint32(start+12)!==0x49484452)fail('Invalid PNG header');
  const w=v.getUint32(start+16),h=v.getUint32(start+20);if(!int(w,1,2048)||!int(h,1,2048))fail('PNG dimensions exceed 2048');pixels+=w*h;if(pixels>8*1024*1024)fail('Decoded texture pixel budget exceeded');
  let pos=start+8,ended=false;while(pos<end){if(pos+12>end)fail('Truncated PNG');const n=v.getUint32(pos),type=v.getUint32(pos+4);if(n>end-pos-12)fail('Invalid PNG chunk');if([0x6163544c,0x6663544c,0x66644154].includes(type))fail('Animated PNG not supported');pos+=12+n;if(type===0x49454e44){if(n!==0||pos!==end)fail('Invalid PNG end');ended=true;break}}if(!ended)fail('Missing PNG end');
 }
 for(const t of textures){if(!int(t.source,0,images.length-1)||t.sampler!==undefined&&!int(t.sampler,0,samplers.length-1))fail('Invalid texture reference')}
 const checkTexture=t=>{if(!t||!int(t.index,0,textures.length-1)||t.texCoord!==undefined&&!int(t.texCoord,0,1))fail('Invalid texture info')};
 for(const m of json.materials??[]){for(const container of [m,m.pbrMetallicRoughness,...Object.values(m.extensions??{})])if(container)for(const [k,t] of Object.entries(container))if(k.endsWith('Texture'))checkTexture(t)}
 const sizes={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4},components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};let elements=0;
 for(const a of acc){const b=views[a.bufferView],unit=sizes[a.componentType]*components[a.type],off=a.byteOffset??0,stride=b?.byteStride??unit;if(!b||a.sparse||!unit||!int(a.count,1,300000)||!int(off)||stride<unit||off+(a.count-1)*stride+unit>b.byteLength)fail('Invalid accessor');elements+=a.count*components[a.type];if(elements>2000000)fail('Accessor budget exceeded')}
 // Read actual bounded binary values before passing data to the renderer.
 const read=(a,i,c=0)=>{const b=views[a.bufferView],size=sizes[a.componentType],stride=b.byteStride??size*components[a.type],offset=binStart+(b.byteOffset??0)+(a.byteOffset??0)+i*stride+c*size;if(offset%size)fail('Unaligned accessor');switch(a.componentType){case 5120:return v.getInt8(offset);case 5121:return v.getUint8(offset);case 5122:return v.getInt16(offset,true);case 5123:return v.getUint16(offset,true);case 5125:return v.getUint32(offset,true);case 5126:return v.getFloat32(offset,true);default:fail('Unsupported component')}};
 const actual=new Map();for(const a of acc){const lo=Array(components[a.type]).fill(Infinity),hi=lo.map(()=>-Infinity);for(let i=0;i<a.count;i++)for(let c=0;c<lo.length;c++){const x=read(a,i,c);if(!Number.isFinite(x))fail('Non-finite accessor value');lo[c]=Math.min(lo[c],x);hi[c]=Math.max(hi[c],x)}actual.set(a,{lo,hi})}
 const boundsMatch=(declared,computed)=>Array.isArray(declared)&&declared.length===computed.length&&declared.every((x,i)=>Number.isFinite(x)&&Math.fround(x)===Math.fround(computed[i]));
 const counts=meshes.map(m=>{let triangles=0;if(!Array.isArray(m.primitives)||!int(m.primitives.length,1,32))fail('Invalid primitives');for(const p of m.primitives){const a=acc[p.attributes?.POSITION];if((p.mode??4)!==4||!a||a.type!=='VEC3'||a.componentType!==5126||p.targets?.length)fail('Only static triangle meshes supported');const bounds=actual.get(a);if(!boundsMatch(a.min,bounds.lo)||!boundsMatch(a.max,bounds.hi))fail('Position bounds do not match binary data');if(bounds.lo.some((x,i)=>Math.max(Math.abs(x),Math.abs(bounds.hi[i]))>1000000))fail('Position magnitude budget exceeded');
 for(const n of Object.values(p.attributes))if(!int(n,0,acc.length-1)||acc[n].count!==a.count)fail('Invalid attribute or vertex count');
 if(p.material!==undefined&&!int(p.material,0,(json.materials??[]).length-1))fail('Invalid material index');const index=p.indices===undefined?null:acc[p.indices];if(p.indices!==undefined&&(!index||index.type!=='SCALAR'||![5121,5123,5125].includes(index.componentType)))fail('Invalid indices');if(index&&(actual.get(index).lo[0]<0||actual.get(index).hi[0]>=a.count))fail('Triangle index out of range');
 const n=index?.count??a.count;if(n%3)fail('Incomplete triangles');triangles+=n/3}return triangles});
 const seen=new Set(),visiting=new Set();let triangles=0;function visit(i){if(!int(i,0,nodes.length-1)||visiting.has(i)||seen.has(i))fail('Invalid or repeated scene node');visiting.add(i);seen.add(i);const n=nodes[i];if(n.skin!==undefined||n.camera!==undefined)fail('Unsupported node');for(const [key,len] of [['matrix',16],['translation',3],['rotation',4],['scale',3]])if(n[key]!==undefined&&(!Array.isArray(n[key])||n[key].length!==len||n[key].some(x=>!Number.isFinite(x)||Math.abs(x)>1000000)))fail('Invalid node transform');if(n.mesh!==undefined){if(!int(n.mesh,0,meshes.length-1))fail('Invalid mesh');triangles+=counts[n.mesh];if(triangles>budgets.triangles)fail('Triangle budget exceeded')}for(const c of n.children??[])visit(c);visiting.delete(i)}
 // Validate each scene independently, accounting for repeated mesh instances.
 for(const s of scenes){seen.clear();visiting.clear();triangles=0;for(const i of s.nodes??[])visit(i)}
 const chosen=scenes[json.scene??0];if(!chosen)fail('Invalid default scene');seen.clear();visiting.clear();triangles=0;for(const i of chosen.nodes??[])visit(i);if(!triangles)fail('Empty scene');return {bytes:buffer.byteLength,triangles,nodes:seen.size,images:images.length,pixels};
}

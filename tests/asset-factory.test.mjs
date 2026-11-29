import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createSample,exportAsset} from '../v12/asset-core.mjs';
const html=readFileSync(new URL('../v12/factory.html',import.meta.url),'utf8');const source=html.split('/* CORE START */')[1].split('/* CORE END */')[0];const {render}=new Function(source+'\nreturn {render}')();
const a={version:1,name:'sample.glb',format:'glb',data:Buffer.from(exportAsset(createSample())).toString('base64'),poster:''};
const s={name:'Test',lang:'en',bg:'#ffffff',fg:'#111111',accent:'#777777',blocks:[{id:'btest',type:'hero',title:'3D',body:'Model',label:'',url:'',asset:a}]};
test('portable site export includes actual embedded model bytes and no scripts',()=>{const h=render(s);assert(h.includes('data:model/gltf-binary;base64,'+a.data));assert(h.includes('download="sample.glb"'));assert(!h.includes('<script>'));});
test('rejects non-image poster or hostile filename',()=>{for(const asset of [{...a,poster:'data:text/html;base64,AAAA'},{...a,name:'x"onerror=".glb'}])assert.throws(()=>render({...s,blocks:[{...s.blocks[0],asset}]}))});

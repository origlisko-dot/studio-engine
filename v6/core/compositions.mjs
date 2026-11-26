import {search} from '../../v5/brain/search.mjs';
import {validateFrames} from '../../v3/core/timeline.mjs';
export const materials=Object.freeze({
 ceramic:{color:0xdcded3,roughness:.32,metalness:0,clearcoat:.3},
 brushed:{color:0xb4bbc4,roughness:.29,metalness:1,anisotropy:.7},
 glass:{color:0xcde9ed,roughness:.08,metalness:0,transmission:.96,thickness:.6,ior:1.46},
 liquid:{color:0x347bbd,roughness:.15,metalness:0,transmission:.74,thickness:.8,ior:1.333,clearcoat:.3},
 iridescent:{color:0xa9b5d5,roughness:.24,metalness:.7,iridescence:.85,iridescenceIOR:1.4,iridescenceThicknessRange:[120,380]}
});
export const environments=Object.freeze({
 gallery:{background:0xe3ded3,floor:0xc4bdb0,key:0xfff2da,rim:0xb3caff,intensity:3},
 night:{background:0x121b28,floor:0x25364c,key:0xabcfff,rim:0xf5ac76,intensity:4},
 laboratory:{background:0x26372f,floor:0x354b40,key:0xe5f7ff,rim:0xccecb3,intensity:3.5}
});
const frame=(t,angle,height,zoom)=>({t,angle,height,zoom,reveal:t});
export const compositions=Object.freeze({
 cinema:{name:'Cinematic reveal',environment:'night',material:'brushed',shape:'vessel',frames:[frame(0,-.75,.25,5.5),frame(.5,.75,.5,4),frame(1,2,.2,5.6)]},
 editorial:{name:'Architectural still life',environment:'gallery',material:'ceramic',shape:'vessel',frames:[frame(0,.1,.15,5.8),frame(.5,.55,.35,5.3),frame(1,1,.15,5.8)]},
 kinetic:{name:'Optical sculpture',environment:'laboratory',material:'iridescent',shape:'ring',frames:[frame(0,-.5,.35,5.8),frame(.5,1.4,.8,4.8),frame(1,3,.25,5.8)]}
});
export function recommend(brief){const sources=search(brief,5);const ids=sources.map(x=>x.id);let preset='cinema';if(ids.includes('editorial')||ids.includes('contrast-text'))preset='editorial';else if(ids.includes('kinetic')||ids.includes('material-response'))preset='kinetic';return {preset,sources,mode:'BM25 / deterministic rule',matched:sources.length>0}}
export function validateProject(p){if(!p||p.version!==1||(!Object.hasOwn(materials,p.material)&&p.material!=='original')||!Object.hasOwn(environments,p.environment)||!['vessel','ring','capsule','imported'].includes(p.shape)||!['smooth','linear'].includes(p.easing)||!Number.isFinite(p.duration)||p.duration<2||p.duration>15)throw Error('Invalid project');const frames=validateFrames(p.frames);if(frames.some(f=>Math.abs(f.angle)>6.28||f.height< -2||f.height>3))throw Error('Camera outside editor range');if(p.assetHash!==undefined&&(p.shape!=='imported'||typeof p.assetHash!=='string'||!/^[a-f0-9]{64}$/.test(p.assetHash)))throw Error('Invalid asset fingerprint');return {version:1,material:p.material,environment:p.environment,shape:p.shape,easing:p.easing,duration:p.duration,frames,...(p.assetHash?{assetHash:p.assetHash}:{})}}
export function presetProject(id){if(!Object.hasOwn(compositions,id))throw Error('Unknown composition');const p=compositions[id];return validateProject({version:1,...p,easing:'smooth',duration:6})}

import {validateProject,presetProject} from '../../v6/core/compositions.mjs';
import {esc,themes} from '../../v4/core/builder.mjs';
import {inspectGLB} from './glb.mjs';
import {fingerprint,requireMatchingAsset} from '../../v6/core/identity.mjs';
const text=(s,max)=>{if(typeof s!=='string'||!s.trim()||s.length>max)throw Error('Invalid text');return s.trim()};
export function validateSite(s){
 if(!s||s.version!==1||!['he','en'].includes(s.lang)||!themes.includes(s.theme)||!Array.isArray(s.sections)||s.sections.length<3||s.sections.length>10)throw Error('Invalid website project');
 const sections=s.sections.map(x=>{if(!x||!['hero','story','features','scene','contact'].includes(x.type))throw Error('Invalid section');return {type:x.type,title:text(x.title,120),body:text(x.body,800)}});
 if(sections[0].type!=='hero'||sections.at(-1).type!=='contact'||['hero','scene','contact'].some(t=>sections.filter(x=>x.type===t).length!==1))throw Error('Hero first, contact last, exactly one scene');
 const scene=validateProject(s.scene);if(scene.shape==='imported'&&!scene.assetHash)throw Error('Imported model fingerprint required');
 return {version:1,brand:text(s.brand,80),lang:s.lang,theme:s.theme,sections,scene};
}
export function newSite(brand='FORM Studio',brief='Interactive product concept',theme='cinema',lang='he'){const h=lang==='he';return validateSite({version:1,brand,lang,theme,scene:presetProject(theme==='kinetic'?'kinetic':theme==='editorial'?'editorial':'cinema'),sections:[{type:'hero',title:brand,body:brief},{type:'scene',title:h?'המוצר במרכז':'Product experience',body:h?'גללו או בחרו נקודת מבט. הדמיה בלבד.':'Scroll or select a viewpoint. Concept only.'},{type:'features',title:h?'פרטים':'Details',body:h?'הוסיפו מידע ונכסים שאושרו.':'Add approved facts and assets.'},{type:'contact',title:h?'השלב הבא':'Next step',body:h?'יש לחבר פרטי קשר מאומתים לפני פרסום.':'Connect verified contact details before release.'}]})}
export async function verifyAsset(site,bytes){const s=validateSite(site);if(s.scene.shape==='imported'){if(!(bytes instanceof ArrayBuffer))throw Error('Load exact GLB');inspectGLB(bytes);requireMatchingAsset(s.scene,await fingerprint(bytes))}else if(bytes!==null&&bytes!==undefined)throw Error('Unexpected model bytes');return s}
export function base64(bytes){if(!bytes)return '';let a=new Uint8Array(bytes),out='';for(let i=0;i<a.length;i+=24576)out+=btoa(String.fromCharCode(...a.subarray(i,i+24576)));return out}
export function decode64(s){if(typeof s!=='string'||s.length>7_000_000)throw Error('Invalid asset encoding');return Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer}
export const jsonScript=x=>JSON.stringify(x).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');

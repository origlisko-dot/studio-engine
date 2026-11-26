const fields=['angle','height','zoom','reveal'];
export const defaultFrames=[{t:0,angle:-.65,height:.4,zoom:5,reveal:0},{t:.5,angle:1.1,height:.7,zoom:3.8,reveal:.6},{t:1,angle:2.5,height:.15,zoom:5.2,reveal:1}];
export function validateFrames(frames){
 if(!Array.isArray(frames)||frames.length<2||frames.length>30)throw Error('2–30 keyframes required');
 const result=frames.map(f=>{if(!f||!Number.isFinite(f.t)||f.t<0||f.t>1||!fields.every(k=>Number.isFinite(f[k])))throw Error('Invalid keyframe');if(f.zoom<2||f.zoom>10||Math.abs(f.angle)>20||Math.abs(f.height)>4||f.reveal<0||f.reveal>1)throw Error('Out of range');return Object.fromEntries(['t',...fields].map(k=>[k,f[k]]))}).sort((a,b)=>a.t-b.t);
 if(result[0].t!==0||result.at(-1).t!==1||result.some((f,i)=>i&&f.t===result[i-1].t))throw Error('Unique endpoints 0 and 1 required');return result;
}
export function sample(frames,p,easing='smooth'){
 if(!Number.isFinite(p))throw Error('Invalid time');p=Math.max(0,Math.min(1,p));let i=frames.findIndex(f=>f.t>=p);if(i===0)return {...frames[0]};if(i<0)i=frames.length-1;
 const a=frames[i-1],b=frames[i];let t=(p-a.t)/(b.t-a.t);if(easing==='smooth')t=t*t*(3-2*t);
 return {t:p,...Object.fromEntries(fields.map(k=>[k,a[k]+(b[k]-a[k])*t]))};
}
export function upsertFrame(frames,f){return validateFrames([...frames.filter(x=>Math.abs(x.t-f.t)>1e-8),f])}

export const paths={
 cinema:[{t:0,a:-.6,y:.2,r:5.8,x:0},{t:.5,a:1.1,y:.65,r:4.6,x:0},{t:1,a:2.5,y:.15,r:5.2,x:0}],
 editorial:[{t:0,a:.15,y:.15,r:5.7,x:0},{t:.5,a:.8,y:.35,r:5.2,x:0},{t:1,a:1.6,y:.2,r:5.5,x:0}],
 lab:[{t:0,a:.35,y:.3,r:6,x:0},{t:.5,a:.75,y:.45,r:6.4,x:.5},{t:1,a:1.1,y:.6,r:6.8,x:1}]
};
export function pose(mode,p){if(!Object.hasOwn(paths,mode)||!Number.isFinite(p))throw Error('Invalid pose');p=Math.min(1,Math.max(0,p));const f=paths[mode],i=p<=.5?0:1,a=f[i],b=f[i+1];let t=(p-a.t)/(b.t-a.t);t=t*t*(3-2*t);return Object.fromEntries(['a','y','r','x'].map(k=>[k,a[k]+(b[k]-a[k])*t]))}
export function damp(current,target,dt,rate=10){return current+(target-current)*(1-Math.exp(-Math.max(0,Math.min(.1,dt))*rate))}

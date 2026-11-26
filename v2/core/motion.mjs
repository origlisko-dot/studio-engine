export function clamp(x,min=0,max=1){return Math.max(min,Math.min(max,x))}
export function interpolate(a,b,t){return a+(b-a)*clamp(t)}
export function cameraAt(progress){const p=clamp(progress);const frames=[[0,0,0.25,4.8],[.5,1.25,.65,3.4],[1,2.7,.2,4.4]];const i=p<=.5?0:1;const a=frames[i],b=frames[i+1];const t=(p-a[0])/(b[0]-a[0]);const eased=t*t*(3-2*t);return {angle:interpolate(a[1],b[1],eased),height:interpolate(a[2],b[2],eased),radius:interpolate(a[3],b[3],eased)}}
export function bindScroll(section,onProgress){
  let frame=0; const read=()=>{frame=0;const rect=section.getBoundingClientRect();onProgress(clamp(-rect.top/Math.max(1,section.offsetHeight-innerHeight)))};
  const queue=()=>{if(!frame)frame=requestAnimationFrame(read)};
  addEventListener("scroll",queue,{passive:true});addEventListener("resize",queue);queue();
  return ()=>{removeEventListener("scroll",queue);removeEventListener("resize",queue);cancelAnimationFrame(frame)};
}
export function magnetic(button,reduce){
  const move=e=>{if(reduce()||e.pointerType==="touch")return;const r=button.getBoundingClientRect();button.style.translate=clamp((e.clientX-r.left-r.width/2)*.16,-12,12)+"px "+clamp((e.clientY-r.top-r.height/2)*.22,-10,10)+"px"};
  const reset=()=>button.style.translate="0 0";button.addEventListener("pointermove",move);button.addEventListener("pointerleave",reset);button.addEventListener("blur",reset);
  return ()=>{button.removeEventListener("pointermove",move);button.removeEventListener("pointerleave",reset);button.removeEventListener("blur",reset);reset()};
}

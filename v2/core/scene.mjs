import {cameraAt} from './motion.mjs';
// Generic procedural concept, not a dimensionally accurate gas product.
export async function createScene(host,{disabled=false}={}){
 if(disabled){host.dataset.renderer="fallback";return null}
 let renderer,scene,observer,visibility,contextLost,disposed=false,visible=true,frame=0,progress=0,offset=0,selected="#a6b5a8";
 let draw=()=>{};
 try{
  const T=await import("three");
  renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:"low-power"});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setClearColor(0,0);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
  scene=new T.Scene();const camera=new T.PerspectiveCamera(36,1,.1,100);
  const group=new T.Group();scene.add(group);
  const paint=new T.MeshStandardMaterial({color:selected,metalness:.45,roughness:.27});
  const steel=new T.MeshStandardMaterial({color:0x6f777c,metalness:.8,roughness:.28});
  const brass=new T.MeshStandardMaterial({color:0xcaa15e,metalness:.72,roughness:.35});
  const profile=[[0,-1.14],[.52,-1.14],[.6,-1.08],[.67,-.94],[.71,-.74],[.71,.54],[.67,.73],[.55,.88],[.34,.98],[.17,1.01],[0,1.01]];
  const body=new T.Mesh(new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),72),paint);group.add(body);
  function part(geometry,mat,y,x=0,z=0){const m=new T.Mesh(geometry,mat);m.position.set(x,y,z);group.add(m);return m}
  part(new T.CylinderGeometry(.18,.18,.19,32),brass,1.07);
  part(new T.CylinderGeometry(.32,.32,.07,40),steel,1.27);
  part(new T.CylinderGeometry(.53,.59,.13,56),steel,-1.12);
  for(const x of [-.26,.26])part(new T.CylinderGeometry(.045,.045,.25,12),steel,1.15,x);
  const band=part(new T.TorusGeometry(.712,.012,8,72),steel,-.54);band.rotation.x=Math.PI/2;
  scene.add(new T.HemisphereLight(0xf4faff,0x394137,2.3));
  for(const [c,i,x,y,z] of [[0xf4e6cd,5,3,4,5],[0x9bc7ff,3,-4,2,-2],[0xffffff,2,1,0,-5]]){const light=new T.DirectionalLight(c,i);light.position.set(x,y,z);scene.add(light)}
  draw=()=>{frame=0;if(disposed||!visible||document.hidden)return;const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
   renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
   const f=cameraAt(progress),a=f.angle+offset;camera.position.set(Math.sin(a)*f.radius,f.height,Math.cos(a)*f.radius);camera.lookAt(0,.05,0);renderer.render(scene,camera);
  };
  const queue=()=>{if(!frame&&!disposed&&visible&&!document.hidden)frame=requestAnimationFrame(draw)};
  renderer.domElement.setAttribute("aria-hidden","true");host.append(renderer.domElement);host.dataset.renderer="three";
  observer=new ResizeObserver(queue);observer.observe(host);
  visibility=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible)queue()});visibility.observe(host);
  document.addEventListener("visibilitychange",queue);
  contextLost=e=>{e.preventDefault();dispose()};renderer.domElement.addEventListener("webglcontextlost",contextLost);
  function dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);observer?.disconnect();visibility?.disconnect();document.removeEventListener("visibilitychange",queue);renderer.domElement.removeEventListener("webglcontextlost",contextLost);scene.traverse(o=>o.geometry?.dispose());for(const m of [paint,steel,brass])m.dispose();renderer.dispose();renderer.domElement.remove();host.dataset.renderer="fallback"}
  queue();
  return {setProgress(p){progress=p;queue()},orbit(delta){offset+=delta;queue()},color(c){paint.color.set(c);queue()},dispose};
 }catch(err){observer?.disconnect();visibility?.disconnect();scene?.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});renderer?.dispose();renderer?.domElement?.remove();host.dataset.renderer="fallback";host.dataset.reason="3D unavailable";return null}
}

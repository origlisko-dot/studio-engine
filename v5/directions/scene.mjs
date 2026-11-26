import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {makeAsset,disposeAsset,stats} from '../../v3/core/assets.mjs';
import {pose,damp} from './motion.mjs';
export function mount(host,mode,{fallback=false}={}){
 if(fallback)return null;
 let renderer,world,asset,env,room,pmrem,ro,io,frame=0,disposed=false,visible=true,last=0,reduced=false,offset=0,finish='ceramic',progress=0,current=pose(mode,0),positions=[];
 function cleanup(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);ro?.disconnect();io?.disconnect();document.removeEventListener('visibilitychange',wake);if(asset)disposeAsset(asset);env?.dispose();room?.dispose();pmrem?.dispose();renderer?.dispose();renderer?.domElement.remove();host.dataset.renderer='fallback'}
 function wake(){if(!disposed&&visible&&!document.hidden&&!frame)frame=requestAnimationFrame(draw)}
 function rebuild(){if(asset){world.remove(asset);disposeAsset(asset)}asset=makeAsset('vessel',finish);world.add(asset);positions=asset.children.map(o=>o.position.clone());host.dataset.triangles=String(stats(asset).triangles);wake()}
 function draw(now){frame=0;if(disposed||!visible||document.hidden)return;const target=pose(mode,progress);target.a+=offset;const dt=last?Math.min(.1,(now-last)/1000):.016;last=now;let moving=false;for(const k of Object.keys(target)){current[k]=reduced?target[k]:damp(current[k],target[k],dt);if(Math.abs(current[k]-target[k])>.002)moving=true;else current[k]=target[k]}
 const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();camera.position.set(Math.sin(current.a)*current.r,current.y,Math.cos(current.a)*current.r);camera.lookAt(0,0,0);
 asset.children.forEach((o,i)=>{o.position.copy(positions[i]);if(mode==='lab'&&i>0)o.position.y+=current.x*(i===3?-.55:i*.33)});renderer.render(world,camera);if(moving)wake()}
 let camera;
 try{renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setClearColor(0,0);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;world=new T.Scene();camera=new T.PerspectiveCamera(35,1,.1,100);room=new RoomEnvironment();pmrem=new T.PMREMGenerator(renderer);env=pmrem.fromScene(room,.04);world.environment=env.texture;room.dispose();room=null;pmrem.dispose();pmrem=null;world.add(new T.HemisphereLight(0xf2f8ff,0x514d45,1.6));for(const [c,i,x,y,z] of [[0xffffff,4,3,5,4],[0x99bbff,2,-4,1,-3],[0xffd3a0,1.5,1,3,-5]]){const l=new T.DirectionalLight(c,i);l.position.set(x,y,z);world.add(l)}
 renderer.domElement.setAttribute('aria-hidden','true');host.append(renderer.domElement);host.dataset.renderer='webgl';rebuild();ro=new ResizeObserver(wake);ro.observe(host);io=new IntersectionObserver(e=>{visible=e[0].isIntersecting;if(visible){last=0;wake()}else{cancelAnimationFrame(frame);frame=0}});io.observe(host);document.addEventListener('visibilitychange',wake);renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();cleanup()});wake();
 return {setProgress(p){progress=p;wake()},setFinish(f){finish=f;rebuild()},orbit(d){offset=Math.max(-3,Math.min(3,offset+d));wake()},reduce(r){reduced=r;wake()},dispose:cleanup}
 }catch(e){cleanup();return null}
}

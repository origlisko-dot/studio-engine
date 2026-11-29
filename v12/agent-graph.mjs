import * as T from '../node_modules/three/build/three.module.js';
export function createGraph(host,select,isPaused){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setClearColor(0x08111c,0);host.replaceChildren(renderer.domElement);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,1,.1,100),group=new T.Group();scene.add(group);
 scene.add(new T.HemisphereLight(0xd9f7ff,0x20344a,2.5));const light=new T.DirectionalLight(0x83e6d1,2.7);light.position.set(3,6,5);scene.add(light);
 const grid=new T.GridHelper(20,20,0x345b65,0x213e4d);grid.position.y=-2;scene.add(grid);
 const ray=new T.Raycaster(),pointer=new T.Vector2();let meshes=[],angle=0,frame=0,hidden=false,dead=false,radius=13;
 const palette={draft:0x8ab7ff,pending:0x8d9aa8,running:0xf6d36a,completed:0x83e6d1,failed:0xff8086,skipped:0x5e7285};
 function resize(){const w=host.clientWidth,h=host.clientHeight;if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}}const observer=new ResizeObserver(resize);observer.observe(host);resize();
 function clear(){for(const obj of [...group.children]){group.remove(obj);obj.traverse(x=>{x.geometry?.dispose();if(Array.isArray(x.material))x.material.forEach(m=>m.dispose());else x.material?.dispose()})}meshes=[]}
 function setNodes(nodes,mode,selected){clear();const pos=new Map();const depth=new Map();const find=(id,trail=new Set())=>{if(depth.has(id))return depth.get(id);if(trail.has(id))return 0;const n=nodes.find(x=>x.id===id);if(!n)return 0;const seen=new Set(trail);seen.add(id);const d=n.deps.length?1+Math.max(...n.deps.map(k=>find(k,seen))):0;depth.set(id,d);return d};for(const n of nodes)find(n.id);const max=Math.max(0,...depth.values());const columns=new Map();for(const n of nodes){const d=depth.get(n.id);if(!columns.has(d))columns.set(d,[]);columns.get(d).push(n)}
 for(const [d,ns] of columns)ns.forEach((n,i)=>pos.set(n.id,new T.Vector3((d-max/2)*2.7,(i-(ns.length-1)/2)*1.8,(d%2?-.65:.65))));
 for(const n of nodes)for(const dep of n.deps){const a=pos.get(dep),b=pos.get(n.id);if(!a||!b)continue;const delta=b.clone().sub(a),len=delta.length();if(len<.1)continue;group.add(new T.ArrowHelper(delta.normalize(),a.clone().addScaledVector(delta,.55),Math.max(.15,len-1.1),0x557f92,.27,.18))}
 for(const n of nodes){const color=palette[mode==='live'?n.state:'draft']??palette.pending;const m=new T.Mesh(new T.IcosahedronGeometry(.48,2),new T.MeshStandardMaterial({color,metalness:.45,roughness:.25,emissive:color,emissiveIntensity:.16}));m.position.copy(pos.get(n.id));m.userData.id=n.id;group.add(m);meshes.push(m);const ring=new T.Mesh(new T.TorusGeometry(n.id===selected?.72:.62,.025,8,48),new T.MeshBasicMaterial({color:n.id===selected?0xffffff:color,transparent:true,opacity:n.id===selected?1:.5}));ring.rotation.x=Math.PI/2;ring.position.copy(m.position);group.add(ring)}
 radius=Math.max(8,Math.max(max*2.7,Math.max(...[...columns.values()].map(x=>x.length*1.8),1))*1.2+5);resize();draw();
 }
 function draw(){camera.position.set(Math.sin(angle)*radius,3.8,Math.cos(angle)*radius);camera.lookAt(0,0,0);renderer.render(scene,camera)}
 let last=performance.now();function tick(now){if(dead)return;const dt=Math.min(.05,(now-last)/1000);last=now;if(!hidden&&!document.hidden){if(!isPaused())angle+=dt*.12;draw()}frame=requestAnimationFrame(tick)}frame=requestAnimationFrame(tick);
 function pick(e){const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-((e.clientY-rect.top)/rect.height)*2+1);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(meshes,false)[0];if(hit)select(hit.object.userData.id)}renderer.domElement.addEventListener('click',pick);
 return {setNodes,hide(v){hidden=v;host.hidden=v;host.style.display=v?'none':'grid';if(!v){resize();draw()}},turn(){angle+=Math.PI/6;if(!hidden)draw()},dispose(){dead=true;cancelAnimationFrame(frame);observer.disconnect();renderer.domElement.removeEventListener('click',pick);clear();grid.geometry.dispose();grid.material.dispose();renderer.dispose();renderer.domElement.remove()}};
}

import {defaultFrames,validateFrames,sample,upsertFrame} from './core/timeline.mjs';
import {recommend} from './core/design.mjs';
const $=id=>document.getElementById(id),host=$('scene');
let frames=validateFrames(defaultFrames),p=0,playing=false,raf=0,last=0,redraw=()=>{},asset=null,T=null,renderer=null,world=null,camera=null,bg=null,api=null,visible=true;
const media=matchMedia('(prefers-reduced-motion: reduce)');$('reduce').checked=media.matches;
function status(s){$('timeline-status').textContent=s}
function draw(){const f=sample(frames,p,$('easing').value);for(const k of ['angle','height','zoom'])$(k).value=f[k];$('time').value=p;$('time-label').textContent=Math.round(p*100)+'%';redraw(f)}
function showKeys(){$('keys').replaceChildren();for(const f of frames){const b=document.createElement('button');b.textContent=Math.round(f.t*100)+'%';b.setAttribute('aria-label','מעבר לנקודת זמן '+b.textContent);b.onclick=()=>{stop();p=f.t;draw()};$('keys').append(b)}status(frames.length+' keyframes')}
function stop(){playing=false;cancelAnimationFrame(raf);raf=0;$('play').setAttribute('aria-pressed','false');$('play').textContent='נגן'}
function tick(t){if(!playing)return;if(document.hidden||!visible||$('reduce').checked){stop();return}if(last)p=Math.min(1,p+(t-last)/6000);last=t;draw();if(p>=1)stop();else raf=requestAnimationFrame(tick)}
$('play').onclick=()=>{if(playing){stop();return}if($('reduce').checked){status('הפעלת אנימציה אוטומטית מושבתת');return}if(p>=1)p=0;playing=true;last=0;$('play').textContent='עצור';$('play').setAttribute('aria-pressed','true');raf=requestAnimationFrame(tick)};
$('time').oninput=e=>{stop();p=Number(e.target.value);draw()};
for(const k of ['angle','height','zoom'])$(k).oninput=()=>{stop();redraw({...sample(frames,p),angle:Number($('angle').value),height:Number($('height').value),zoom:Number($('zoom').value)})};
$('key').onclick=()=>{try{frames=upsertFrame(frames,{t:p,angle:Number($('angle').value),height:Number($('height').value),zoom:Number($('zoom').value),reveal:p});showKeys();draw()}catch(e){status(e.message)}};
$('reset').onclick=()=>{stop();frames=validateFrames(defaultFrames);p=0;showKeys();draw()};$('easing').onchange=draw;
$('reduce').onchange=()=>{if($('reduce').checked)stop()};media.addEventListener('change',e=>{$('reduce').checked=e.matches;if(e.matches)stop()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else draw()});
const observer=new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(!visible)stop();else draw()});observer.observe(host);
function download(data,name,type){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('export-json').onclick=()=>download(JSON.stringify({version:1,easing:$('easing').value,frames},null,2),'form-timeline.json','application/json');
$('brief-form').onsubmit=e=>{e.preventDefault();const list=$('recommendations');list.replaceChildren();try{for(const r of recommend($('brief').value).slice(0,3)){const article=document.createElement('article');article.className='recommendation';const title=document.createElement('h3');title.textContent=r.title+' — '+r.score+' התאמות מילים';article.append(title);const note=document.createElement('p');note.textContent=r.matches.length?'מילים תואמות: '+r.matches.join(', '):'אין התאמה ישירה; כיוון לבחינה בלבד';article.append(note);const ul=document.createElement('ul');for(const v of r.principles){const li=document.createElement('li');li.textContent=v;ul.append(li)}article.append(ul);const risk=document.createElement('p');risk.textContent='סיכונים: '+r.risks.join(' / ');article.append(risk);const a=document.createElement('a');a.href=r.source;a.textContent='מקור השראה';article.append(a);list.append(article)}}catch(err){list.textContent=err.message}};
showKeys();draw();
try{
 T=await import('three');api=await import('./core/assets.mjs');const shader=await import('./core/shaders.mjs');
 function rebuild(){if(asset){world?.remove(asset);api.disposeAsset(asset)}asset=api.makeAsset($('asset').value,$('finish').value);world?.add(asset);const s=api.stats(asset);$('stats').textContent=s.triangles+' TRI / '+s.meshes+' MESH';draw()}
 $('asset').onchange=rebuild;$('finish').onchange=rebuild;
 $('export-glb').disabled=false;$('export-glb').onclick=async()=>{const button=$('export-glb');button.disabled=true;let exportAsset;try{const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js');exportAsset=api.makeAsset($('asset').value,$('finish').value);const glb=await new GLTFExporter().parseAsync(exportAsset,{binary:true});download(glb,'form-'+$('asset').value+'.glb','model/gltf-binary');$('asset-status').textContent='GLB נוצר בהצלחה'}catch(e){$('asset-status').textContent='ייצוא נכשל: '+e.message}finally{if(exportAsset)api.disposeAsset(exportAsset);button.disabled=false}};
 try{
  if(new URLSearchParams(location.search).has('fallback'))throw Error('Forced fallback');
  renderer=new T.WebGLRenderer({antialias:true,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;world=new T.Scene();camera=new T.PerspectiveCamera(35,1,.1,100);
  bg=new T.Mesh(new T.PlaneGeometry(2,2),shader.makeBackdrop());bg.frustumCulled=false;bg.renderOrder=-10;world.add(bg);
  world.add(new T.HemisphereLight(0xf2f7ff,0x444c55,2.5));
  for(const [c,i,x,y,z] of [[0xffffff,5,3,4,5],[0xa5c6ff,4,-4,2,-3],[0xffd9af,2,0,1,-5]]){const l=new T.DirectionalLight(c,i);l.position.set(x,y,z);world.add(l)}
  const {RoomEnvironment}=await import('three/addons/environments/RoomEnvironment.js');const room=new RoomEnvironment();const gen=new T.PMREMGenerator(renderer);const env=gen.fromScene(room,.04);world.environment=env.texture;room.dispose();gen.dispose();
  host.append(renderer.domElement);renderer.domElement.setAttribute('aria-hidden','true');host.dataset.renderer='webgl';$('renderer').textContent='WEBGL / PBR';
  redraw=f=>{if(!visible||document.hidden)return;const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();camera.position.set(Math.sin(f.angle)*f.zoom,f.height,Math.cos(f.angle)*f.zoom);camera.lookAt(0,0,0);bg.material.uniforms.uProgress.value=f.reveal;bg.material.uniforms.uStyle.value=Number($('shader').value);renderer.render(world,camera)};
  $('shader').onchange=draw;const resize=new ResizeObserver(draw);resize.observe(host);
  let cleaned=false;function cleanup(){if(cleaned)return;cleaned=true;stop();resize.disconnect();redraw=()=>{};renderer.domElement.remove();host.dataset.renderer='fallback';$('renderer').textContent='STATIC FALLBACK';if(asset){world.remove(asset);api.disposeAsset(asset);asset=null}bg.geometry.dispose();bg.material.dispose();env.dispose();renderer.dispose();world=null}
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();cleanup()});addEventListener('pagehide',e=>{if(!e.persisted){cleanup();observer.disconnect()}});
 }catch(e){renderer?.dispose();renderer?.domElement?.remove();world=null;host.dataset.renderer='fallback';$('renderer').textContent='STATIC FALLBACK';$('asset-status').textContent='WebGL לא זמין; ייצוא גיאומטריה עדיין אפשרי'}
 rebuild();
}catch(e){$('renderer').textContent='MODULE UNAVAILABLE';$('asset-status').textContent='יש להתקין את התלויות ולהפעיל שרת מקומי.'}

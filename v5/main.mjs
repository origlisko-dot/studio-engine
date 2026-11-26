import {createScene} from '../v2/core/scene.mjs';
import {bindScroll,clamp} from '../v2/core/motion.mjs';
const $=id=>document.getElementById(id),host=$('stage'),media=matchMedia('(prefers-reduced-motion: reduce)');
const chapters=[['צורה מדויקת.','תנועה מדורגת חושפת את הצורה. זהו אובייקט גנרי שנוצר לצורך בדיקת המנוע.'],['אור וחומר.','זווית המצלמה והאור מדגישים את הגימור. בחרו חומר כדי לראות את שינוי הצבע.'],['תנועה עם מטרה.','חוויה אינטראקטיבית צריכה להוביל לתוכן ברור ולפעולה זמינה, גם ללא תלת־ממד.']];
let reduced=media.matches,scene=null,progress=0,offset=0,color='#a6b5a8',active=-1;
function render(p){progress=clamp(p);const q=reduced?0:progress;scene?.setProgress(q);const n=Math.min(2,Math.floor(q*3));if(n!==active){active=n;$('chapter-no').textContent='0'+(n+1)+' / 03';$('chapter-title').textContent=chapters[n][0];$('chapter-body').textContent=chapters[n][1]}$('bar').style.width=(q*100)+'%';$('progress').textContent=Math.round(q*100)+'%';host.style.setProperty('--tilt',(offset*20+q*8)+'deg')}
function setReduced(v){reduced=v;document.documentElement.classList.toggle('reduced',v);$('reduce').setAttribute('aria-pressed',String(v));render(progress)}
$('reduce').onclick=()=>setReduced(!reduced);media.addEventListener('change',e=>setReduced(e.matches));setReduced(reduced);
const clean=bindScroll($('experience'),render);
for(const [id,d] of [['prev',-.35],['next-angle',.35]])$(id).onclick=()=>{const next=clamp(offset+d,-2,2);scene?.orbit(next-offset);offset=next;render(progress)};
for(const b of document.querySelectorAll('[data-color]'))b.onclick=()=>{color=b.dataset.color;for(const x of document.querySelectorAll('[data-color]'))x.setAttribute('aria-pressed',String(x===b));$('finish-status').textContent='גימור נבחר: '+b.textContent;host.style.setProperty('--hue',({'#a6b5a8':'0deg','#aeb8c8':'25deg','#37628a':'65deg'})[color]);scene?.color(color)};
function rendererLabel(){$('renderer').textContent=host.dataset.renderer==='three'?'WEBGL / 3D':'STATIC FALLBACK'}
const observer=new MutationObserver(rendererLabel);observer.observe(host,{attributes:true,attributeFilter:['data-renderer']});
scene=await createScene(host,{disabled:new URLSearchParams(location.search).has('fallback')});scene?.orbit(offset);scene?.color(color);rendererLabel();render(progress);
addEventListener('pagehide',e=>{if(!e.persisted){clean();observer.disconnect();scene?.dispose()}});

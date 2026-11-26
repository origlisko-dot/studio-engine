import {bindScroll,magnetic,clamp} from './core/motion.mjs';
import {createScene} from './core/scene.mjs';
const $=id=>document.getElementById(id);
const host=$("stage"), media=matchMedia("(prefers-reduced-motion: reduce)");
let reduced=media.matches,position=0,angle=0,current=-1,scene=null;
const chapters=[["מוצר במרכז.","מצלמה הנשלטת בגלילה. הממשק נשאר נגיש גם כאשר המנוע הגרפי אינו זמין."],["חומר. אור. עומק.","חשיפה הדרגתית של החומר, הצורה והפרטים באמצעות שינוי זווית המצלמה."],["חוויה שהופכת לפעולה.","הצגת מוצר עם ניווט ברור, גימורים לבחירה ואינטראקציות שנשארות נגישות."]];
function render(p){position=clamp(p);const q=reduced?0:position;scene?.setProgress(q);const n=Math.min(2,Math.floor(q*3));if(current!==n){current=n;$("chapter-no").textContent="0"+(n+1)+" / 03";$("chapter-title").textContent=chapters[n][0];$("chapter-text").textContent=chapters[n][1]}
 $("bar").style.width=(q*100)+"%";$("progress").textContent=Math.round(q*100)+"%";host.style.setProperty("--tilt",(angle+q*12)+"deg")}
function preference(value){reduced=value;document.documentElement.classList.toggle("reduced",value);$("reduce").setAttribute("aria-pressed",String(value));render(position)}
$("reduce").addEventListener("click",()=>preference(!reduced));media.addEventListener("change",e=>preference(e.matches));preference(reduced);
const clean=bindScroll($("story"),render);const magnets=[...document.querySelectorAll(".cta")].map(b=>magnetic(b,()=>reduced));
function orbit(d){angle=clamp(angle+d*25,-45,45);scene?.orbit(d);render(position)}
$("left").addEventListener("click",()=>orbit(-.35));$("right").addEventListener("click",()=>orbit(.35));
$("color").addEventListener("change",e=>{scene?.color(e.target.value);host.querySelector("svg").style.filter="drop-shadow(0 20px 25px #0008) hue-rotate("+({"#a6b5a8":0,"#b1b6bd":30,"#37628a":65}[e.target.value]||0)+"deg)"});
scene=await createScene(host,{disabled:new URLSearchParams(location.search).has("fallback")});if(scene)scene.color($("color").value);
const observer=new MutationObserver(()=>{$("renderer").textContent=host.dataset.renderer==="three"?"THREE.JS / PBR":"STATIC FALLBACK"});observer.observe(host,{attributes:true,attributeFilter:["data-renderer"]});$("renderer").textContent=scene?"THREE.JS / PBR":"STATIC FALLBACK";render(position);
addEventListener("pagehide",e=>{if(e.persisted)return;clean();magnets.forEach(fn=>fn());observer.disconnect();scene?.dispose()},{once:true});

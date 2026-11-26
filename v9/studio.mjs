import {createVariants,validate,audit} from './core/design.mjs';import {start,step,run} from './core/workflow.mjs';import {renderComponent} from './core/render.mjs';
const $=id=>document.getElementById(id),say=s=>$('status').textContent=s;let variants=[],d,job,runtime='',dirty=true;const checkpoint='form-v9-checkpoint';
function mark(){dirty=true;$('approve').checked=false;$('export').disabled=true;job=null;say('נדרש רענון ובדיקה')}
function sync(){for(const k of ['direction','title','body','bg','fg','accent','effect','intensity'])$(k).value=d[k]}
function save(j){localStorage.setItem(checkpoint,JSON.stringify(j))}
function report(j){$('report').textContent=JSON.stringify(j,null,2)}
function render(){try{d=validate(d);$('frame').srcdoc=renderComponent(d,Number($('phase').value),runtime);dirty=false;$('approve').checked=false;$('export').disabled=true;say('תצוגה עודכנה; נדרש אישור')}catch(e){say(e.message)}}
function generate(){try{const r=createVariants($('brief').value);variants=r.variants;d=variants[0];$('sources').replaceChildren();for(const s of r.sources){const a=document.createElement('a');a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=s.title;$('sources').append(a)}sync();mark();render()}catch(e){say(e.message)}}
$('generate').onclick=generate;$('direction').onchange=()=>{d={...variants.find(x=>x.direction===$('direction').value)};sync();mark();render()};
for(const k of ['title','body','bg','fg','accent','effect','intensity'])$(k).oninput=()=>{d={...d,[k]:k==='intensity'?Number($(k).value):$(k).value};mark()};
$('phase').oninput=()=>{mark();render()};$('render').onclick=render;
$('audit').onclick=()=>{try{report(audit(d))}catch(e){say(e.message)}};
$('step').onclick=()=>{try{job=step(job??start(d));save(job);d=job.design;sync();render();report(job)}catch(e){say(e.message)}};
$('auto').onclick=()=>{try{job=run(start(d),save);d=job.design;sync();render();report(job)}catch(e){say(e.message)}};
$('resume').onclick=()=>{try{const raw=localStorage.getItem(checkpoint);if(!raw)throw Error('No checkpoint');job=run(JSON.parse(raw),save);d=validate(job.design);sync();render();report(job)}catch(e){say(e.message)}};
$('approve').onchange=()=>{$('export').disabled=dirty||!$('approve').checked};$('export').onclick=()=>{try{if(dirty||!$('approve').checked)throw Error('Review first');const b=new Blob([renderComponent(d,Number($('phase').value),runtime)],{type:'text/html'}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download='form-component.html';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}catch(e){say(e.message)}};
for(const k of ['desktop','mobile'])$(k).onclick=()=>{$('preview').classList.toggle('mobile',k==='mobile')};
try{const r=await fetch('./generated/runtime.js');if(!r.ok)throw Error('Run npm run build:v9');runtime=await r.text();generate()}catch(e){say(e.message)}

$('proposal').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>100000)throw Error('Proposal too large');const p=JSON.parse(await f.text());d=validate(p.design??p);sync();mark();render();$('sources').textContent='מפרט מיובא — המקורות והאישור אינם מאומתים';say('מפרט נטען; נדרש אימות ואישור מחדש')}catch(err){say(err.message)}finally{e.target.value=''}};

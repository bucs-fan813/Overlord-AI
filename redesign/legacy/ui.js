export function control(localKey){
'use strict';
const $=id=>document.getElementById(id), pages=['Dashboard','Workspace','Models','Engines','Workers','Assets'];
let auth='',state,page=location.hash==='#control/models'?'Models':location.hash==='#control/engines'?'Engines':'Dashboard',url,fetching=false;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const btn=(label,op,id='',disabled=false)=>`<button data-op="${op}" data-id="${esc(id)}" ${disabled?'disabled':''}>${esc(label)}</button>`;
const grid=a=>'<div class="grid">'+a.join('')+'</div>';
const card=(name,value,detail='')=>`<section class="panel"><small>${esc(name)}</small><b>${esc(value)}</b>${esc(detail)}</section>`;
const opts=a=>a.map(([id,name])=>`<option value="${esc(id)}">${esc(name)}</option>`).join('');
const select=(label,id,values)=>`<label>${label}<select id="${id}">${opts(values)}</select></label>`;
const message=e=>$('notice').textContent=e.message||e;
async function api(op,d={}){
 const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+auth},body:JSON.stringify({op,...d})});
 if(localKey && r.status===401){location.reload();throw Error('Session expired');}
 const v=await r.json(); if(!r.ok)throw Error(v.error);return v;
}
function navigate(p){
 page=p;$('heading').textContent=p;message('');
 document.querySelector('nav').innerHTML=pages.map(n=>btn(n,'page',n).replace('<button','<button class="'+(n===p?'on':'')+'"')).join('');
 $('view').innerHTML='';render(true);
}
function modelLabel(id){
 return state.models.find(m=>m.id===id)?.name || (id.startsWith('magnitude:')?'Magnitude':id);
}
function jobs(){
 return '<h2>Job history</h2>'+state.jobs.slice(0,20).map(j=>`<article><div class="row"><strong>${esc(modelLabel(j.request[0].model))}</strong><span>${esc(j.status)} · ${esc(j.progress)}</span></div><small>${esc(j.request[0].prompt.slice(0,120))}</small><div class="actions">${['running','queued'].includes(j.status)?btn('Cancel','cancel',j.id):btn('Retry','retry',j.id)}${j.asset?btn('Preview','preview',j.asset):''}</div></article>`).join('');
}
function assetList(a){
 return grid(a.map(x=>`<section class="panel"><small>${esc(x.request.task)} / ${esc(x.engine)} / ${esc(modelLabel(x.request.model))}</small><p>${esc(x.request.prompt.slice(0,130))}</p>${btn('Preview & download','preview',x.id)}</section>`));
}
function render(first=false){
 const {workers,models,assets,jobs:js}=state;
 $('status').textContent=workers.filter(w=>w.healthy).length+' workers online · '+js.filter(j=>j.status==='queued').length+' queued';
 let v=$('view'),l=$('live');l.innerHTML='';
 if(page==='Dashboard'){
 v.innerHTML=grid([card('ACTIVE',js.filter(j=>j.status==='running').length,js.find(j=>j.status==='running')?.engine||'Worker idle'),card('INSTALLED',models.filter(m=>m.installed).length,'Local artifacts'),card('LIBRARY',assets.length,'Saved outputs')])+
 grid(workers.map(w=>card(w.id,w.healthy?w.free+' MiB free':'Offline',w.healthy?w.cpu+' CPUs · '+w.concurrency+' slots · loaded '+(models.filter(m=>w.loaded.includes(m.sha256)||js.some(j=>j.status==='running'&&j.worker===w.id&&j.request.some(s=>s.digest===m.sha256)&&j.progress.startsWith('Sampling'))).map(m=>m.name).join(', ')||'none'):'')))+'<h2>Recent assets</h2>'+assetList(assets.slice(0,3));l.innerHTML=jobs();
 }
 if(page==='Workspace'){
 if(first){
 v.innerHTML=select('Mode','task',[['language','Language'],['image','Image generation'],['edit','Image editing'],['video','Video generation'],...Object.keys(state.flows).map(k=>[k,'Workflow · '+k])])+
 '<div id="choices"></div><label>Prompt<textarea id="prompt" placeholder="Describe your scene or ask a question…"></textarea></label><div id="params"></div><button class="primary" id="generate" data-op="generate">Run job</button>';
 $('task').onchange=choose;choose();
 }
 l.innerHTML=jobs();
 }
 if(page==='Models'){
 if(first)v.innerHTML='<details><summary>Import or replace a model</summary><p>Discover a repository, select a pinned file and review all manifest fields. Only approve trusted artifacts after checking the license.</p><input id="repo" placeholder="owner/repository">'+btn('Discover','discover')+'<div id="found"></div><textarea id="manifest" placeholder="Paste reviewed JSON manifest"></textarea>'+btn('Approve registration','register')+'</details>';
 l.innerHTML=models.filter(m=>m.engines[0]!=='magnitude').map(m=>`<article><div class="row"><h2>${esc(m.name)}</h2><span>${m.active?'Active':m.installed?'Downloaded':'Registered'} · ${m.choices.length?'Compatible':'Unavailable'} · ${assets.some(x=>x.request.digest===m.sha256)?'Verified run':'Untested'}</span></div><small>${esc(m.repo)} @ ${esc(m.revision)}</small><p>${esc(m.license)} · ${(m.size/1e9).toFixed(2)} GB · ${esc(m.precision)} · ${esc(m.engines.join(', '))}</p>
 ${typeof m.progress==='number'?'<progress value="'+m.progress+'" max="'+m.size+'"></progress>':esc(m.progress)}
 <div class="actions">${btn('Manifest','manifest',m.id)}${btn('Download','download',m.id,!m.approved||m.installed)}${btn(m.active?'Deactivate':'Activate',m.active?'deactivate':'activate',m.id,!m.installed)}${btn('Unload','unload',m.id)}${btn('Remove file','remove',m.id,!m.installed)}${m.previous?btn('Roll back','rollback',m.id):''}</div></article>`).join('');
 }
 if(page==='Engines')v.innerHTML=workers.filter(w=>w.healthy).map(w=>'<h2>'+esc(w.name)+'</h2>'+grid(Object.entries(w.engines).map(([k,e])=>card(k+' · '+(e.version||'planned'),e.healthy?'Ready':e.adapter?'Unavailable':'Planned',Object.keys(e.tasks||{}).join(', ')+' · '+models.filter(m=>m.choices.some(x=>x[0]===w.id&&x[1]===k)).map(m=>m.name).join(', '))))).join('');
 if(page==='Workers'){
 if(first)v.innerHTML='<details><summary>Register a trusted SSH tunnel</summary><p>Provision the worker secret on disk first.</p><input id="wid" placeholder="worker-id"><input id="endpoint" placeholder="http://127.0.0.1:18880">'+btn('Register','worker')+'</details>';
 l.innerHTML=workers.map(w=>`<article><h2>${esc(w.name)} · ${w.healthy?'Online':'Unavailable'}</h2><small>${esc(w.endpoint)}</small>${w.healthy?'<p>'+esc([w.arch,w.cpu+' cores','load '+w.load,w.free+'/'+w.total+' MiB free',w.gpu||'CPU only',w.vram||'No dedicated VRAM',w.concurrency+' slots',...Object.keys(w.engines).filter(k=>w.engines[k].healthy)].join(' · '))+'</p><progress max="'+w.total+'" value="'+(w.total-w.free)+'"></progress>':''}${w.endpoint!=='local'?btn(w.enabled?'Disable':'Enable','toggle',w.id):''}</article>`).join('');
 }
 if(page==='Assets'){
 if(first){v.innerHTML='<input id="search" placeholder="Filter by prompt, task, engine or model">';$('search').oninput=()=>render();}
 l.innerHTML=assetList(assets.filter(x=>JSON.stringify(x).toLowerCase().includes($('search').value.toLowerCase())));
 }
}
function compatible(t){
 return state.models.flatMap(m=>m.choices.filter(([w,k,task])=>task===t&&state.workers.find(x=>x.id===w).available.includes(m.sha256)).map(([w,k])=>({w,k,m})));
}
function choose(){
 const t=$('task').value, flow=state.flows[t], c=compatible(t);
 $('params').innerHTML='';
 const ok=flow?flow.steps.every(s=>compatible(s.task).some(x=>s.model ? x.m.id===s.model : state.workers.some(w=>w.id===x.w&&w.endpoint==='local'))):c.length;
 $('generate').disabled=!ok;
 if(!ok){$('choices').innerHTML='<p class="warn">Unavailable. No active compatible model and worker for this task.</p>';return;}
 if(flow){$('choices').textContent=flow.steps.map(s=>s.model||'Automatic local '+s.task).join(' → ');return;}
 $('choices').innerHTML=select('Model','model',[...new Map(c.map(x=>[x.m.id,x.m.name+' · '+x.m.precision]))])+'<div id="eng"></div>';
 $('model').onchange=()=>{
 const filtered=c.filter(x=>x.m.id===$('model').value);
 $('eng').innerHTML=select('Engine','engine',[...new Set(filtered.map(x=>x.k))].map(k=>[k,k]))+'<div id="wrk"></div>';
 $('engine').onchange=()=>{
 const a=filtered.filter(x=>x.k===$('engine').value);
 $('wrk').innerHTML=select('Compute worker','worker',[['auto','Automatic'],...a.map(x=>[x.w,x.w])]);
 $('worker').onchange=()=>{
 const e=state.workers.find(w=>w.id===($('worker').value==='auto'?a[0].w:$('worker').value)).engines[a[0].k];
 $('params').innerHTML=grid(Object.entries(e.tasks[t]).map(([k,[min,max,v]])=>`<label>${esc(k)}<input data-param="${esc(k)}" type="number" min="${min}" max="${max}" value="${v}"></label>`));
 };$('worker').onchange();
 };$('engine').onchange();
 };$('model').onchange();
}
async function refresh(){
 if(fetching||!auth)return;
 fetching=true;
 try{state=await api('state');if($('login').hidden)render();else{$('login').hidden=true;navigate(page);}}
 catch(e){message(e);$('status').textContent='Connection unavailable';}
 finally{fetching=false;}
}
$('login').onsubmit=e=>{e.preventDefault();auth=$('secret').value;$('secret').value='';refresh();};
if(localKey){
 auth=localKey;
 const label=document.createElement('small');
 label.textContent='Login off';
 $('logout').replaceWith(label);
 $('login').hidden=true;
 refresh().then(()=>{if(state)navigate(page);});
}else $('logout').onclick=()=>location.reload();
$('close').onclick=()=>document.querySelector('dialog').close();
let discovered=[];
document.addEventListener('click',async evt=>{
 const {op,id}=evt.target.dataset;if(!op)return;message('');
 try{
 if(op==='page')return navigate(id);
 if(op==='preview'){
 const a=state.assets.find(x=>x.id===id),v=await api('asset',{id}),b=Uint8Array.from(atob(v.data),x=>x.charCodeAt(0));
 if(url)URL.revokeObjectURL(url);
 const task=a.request.task;
 url=URL.createObjectURL(new Blob([b],{type:task==='image'?'image/png':task==='video'?'video/mp4':'text/plain'}));
 $('preview').innerHTML=(task==='language'?'<pre>'+esc(new TextDecoder().decode(b))+'</pre>':task==='video'?'<video controls src="'+url+'"></video>':'<img alt="Generated asset" src="'+url+'">')+'<p><a download="'+esc(a.file)+'" href="'+url+'">Download</a></p><pre>'+esc(JSON.stringify(a,null,2))+'</pre>';
 document.querySelector('dialog').showModal();return;
 }
 if(op==='generate'||op==='retry'){
 let request;
 if(op==='retry'){const rs=state.jobs.find(j=>j.id===id).request;request=rs.length===1?rs[0]:{workflow:Object.keys(state.flows).find(k=>state.flows[k].steps.every((s,i)=>s.task===rs[i]?.task&&(!s.model||s.model===rs[i]?.model))),prompt:rs.at(-1).prompt};}
 else{
 const task=$('task').value,prompt=$('prompt').value;
 request=state.flows[task]?{workflow:task,prompt}:{task,prompt,model:$('model').value,worker:$('worker').value,engine:$('engine').value,params:Object.fromEntries([...document.querySelectorAll('[data-param]')].map(el=>[el.dataset.param,el.valueAsNumber]))};
 }
 await api('submit',{request});message('Job submitted');
 }else if(op==='discover'){
 discovered=await api('discover',{repo:$('repo').value});$('found').innerHTML=discovered.map((x,i)=>btn(x.file,'select',String(i))).join('')||'No supported top-level artifacts';return;
 }else if(op==='manifest'||op==='select'){
 let m=op==='manifest'?{...state.models.find(x=>x.id===id)}:{version:1,id:'',name:'',type:'',architecture:'',precision:'',hardware:'cpu',tasks:[],engines:[],parameters:null,runtimeMiB:2304,...discovered[Number(id)]};
 for(const k of ['active','installed','choices','progress','previous','approved'])delete m[k];
 $('manifest').value=JSON.stringify(m,null,2);$('manifest').closest('details').open=true;$('manifest').focus();return;
 }else if(op==='register'){
 const m=JSON.parse($('manifest').value);if(!confirm('Approve this manifest and replace any existing '+m.id+' mapping?'))return;
 await api(op,{id:m.id,confirm:m.id,manifest:{...m,approved:true}});
 }else if(op==='worker')await api(op,{id:$('wid').value,endpoint:$('endpoint').value,enabled:true});
 else if(op==='toggle'){const w=state.workers.find(x=>x.id===id);await api('worker',{id,endpoint:w.endpoint,enabled:!w.enabled});}
 else{if(['remove','rollback'].includes(op)&&!confirm(op+' '+id+'?'))return;await api(op,{id,confirm:id});}
 await refresh();
 }catch(e){message(e);}
});
setInterval(()=>{if($('login').hidden)refresh();},5000);
}

import { AUTO_MODEL } from "../types"
import type { Diagnostics, Run, RunMetrics, RunPage, Summary } from "../telemetry"
import type { StudioAdapter } from "../adapter"
import type { Asset, Job, Conversation, Project, TaskKind, SendMessageInput, ModelDescriptor, ModelDefaults, EngineDescriptor } from "../types"

interface HttpAdapterConfig {baseUrl:string;fetch?:typeof fetch}
type Request = {task:string;model:string;prompt:string;params:Record<string,number>}
type RecordJob = {id:string;request:Request[];created:number;status:string;progress:string;asset?:string;finished?:number}
type Output = {id:string;request:Request;job:string;created:number;engine:string;metrics?:RunMetrics}
type Worker = {endpoint:string;id:string;name:string;healthy:boolean;available:string[];free:number;total:number;cpu:number;concurrency:number;engines:Record<string,{healthy:boolean;adapter?:string;version?:string;tasks?:Record<string,unknown>}>}
type Model = {id:string;name:string;precision:string;sha256:string;size:number;architecture:string;engines:string[];tasks:string[];choices:string[][];installed:boolean;active:boolean}
type State = {magnitude:{cli:boolean;enabled:boolean;error:string|null;diskMiB:number};jobs:RecordJob[];assets:Output[];models:Model[];workers:Worker[]}
let key='', config:HttpAdapterConfig
export let localSession = false
let state:State
const cache=new Map<string,Promise<Uint8Array>>(),urls=new Map<string,string>()
const listeners=new Set<()=>void>()
const notify=()=>listeners.forEach(fn=>fn())
async function call<T>(op:string,fields:object={}):Promise<T>{
 const r=await (config.fetch??fetch)(config.baseUrl,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(60000),headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({op,...fields})})
 if(r.status===401 && state)location.reload()
 const d=await r.json()
 if(!r.ok)throw Error(d.error||'Studio request failed')
 return d
}
export function lockStudio(){
 key=""
 cache.clear()
 for (const url of urls.values()) URL.revokeObjectURL(url)
 urls.clear()
 location.reload()
}
export async function connect(secret:string, local=false){
 localSession=local
 key=secret
 try{state=await call<State>('state')}catch(e){key='';throw e}
}
let refreshing:Promise<void>|undefined
function refresh(){
 return refreshing??=call<State>('state').then(d=>{
   state=d;window.dispatchEvent(new CustomEvent('connection',{detail:true}));notify()
 }).catch(()=>window.dispatchEvent(new CustomEvent('connection',{detail:false}))).then(()=>{}).finally(()=>{refreshing=undefined})
}
function bytes(id:string){
 if(!cache.has(id))cache.set(id,call<{data:string}>('asset',{id}).then(x=>Uint8Array.from(atob(x.data),c=>c.charCodeAt(0))).catch(e=>{cache.delete(id);throw e}))
 return cache.get(id)!
}
const storeKey='overwatch.live.organizer.v1'
type Organizer={projects:Project[];patches:Record<string,Partial<Asset>>;links:Record<string,string>;project:Record<string,string|null>;hidden:string[];defaults:Partial<ModelDefaults>;cleared:string[]}
const prefs:Organizer=JSON.parse(localStorage.getItem(storeKey)||'null')??{projects:[],patches:{},links:{},project:{},hidden:[],defaults:{},cleared:[]}
function persist(){localStorage.setItem(storeKey,JSON.stringify(prefs));notify()}
const id=()=>crypto.randomUUID()
const task=(k:TaskKind)=>k==='chat'?'language':k
function ready(m:Model,t:string){
 return m.choices.some(([wid,,kind])=>kind===t&&state.workers.some(w=>w.healthy&&w.id===wid&&w.available.includes(m.sha256)))
}
function pick(k:TaskKind,requested?:string){
 const choices=state.models.filter(m=>ready(m,task(k)))
 const wanted=requested ?? prefs.defaults[k]
 const selected=choices.find(m=>m.id===wanted)
 if(requested&&requested!=='auto'&&!selected)throw Error('This model is not active on a compatible worker.')
 return selected?.id??choices[0]?.id??'auto'
}
function jobs():RecordJob[]{
 const known=new Set(state.jobs.map(j=>j.id))
 return [...state.jobs,...state.assets.filter(a=>!known.has(a.job)).map(a=>({id:a.job,request:[a.request],created:a.created,status:'done',asset:a.id,progress:'complete'}))]
}
function asJob(j:RecordJob):Job{
 const r=j.request.at(-1)!
 return {id:j.id,title:r.prompt.slice(0,64),prompt:r.prompt,kind:r.task==='language'?'chat':r.task==='video'?'video':'image',modelId:r.model,status:j.status==='done'?'completed':j.status as Job['status'],progress:j.status==='done'?100:0,count:1,aspectRatio:'1:1',createdAt:j.created*1000,finishedAt:j.finished?j.finished*1000:null,durationSec:j.finished?Math.max(0,j.finished-j.created):state.assets.find(a=>a.id===j.asset)?.metrics?.total_s??null,generationTps:state.assets.find(a=>a.id===j.asset)?.metrics?.generation_tps??null,projectId:prefs.project[j.id]??null,resultAssetIds:j.asset&&r.task!=='language'?[j.asset]:[],note:j.progress}
}
async function picture(a:Output):Promise<Asset>{
 const b=await bytes(a.id)
 if(!urls.has(a.id))urls.set(a.id,URL.createObjectURL(new Blob([b.slice()],{type:'image/png'})))
 return {id:a.id,kind:'image',title:a.request.prompt.slice(0,60),url:urls.get(a.id)!,prompt:a.request.prompt,modelId:a.request.model,aspectRatio:'1:1',seed:a.request.params['seed']??0,createdAt:a.created*1000,favorite:false,saved:true,projectId:prefs.project[a.job]??null,collection:'Generated',durationSec:a.metrics?.total_s??null,jobId:a.job,parentId:null,...prefs.patches[a.id]}
}
function grouped(){
 const groups=new Map<string,RecordJob[]>()
 for(const j of jobs()){
   const k=prefs.links[j.id]??j.id
   if((!prefs.links[j.id]&&j.request[0]!.task!=='language')||prefs.hidden.includes(k))continue
   if(!groups.has(k))groups.set(k,[])
   groups.get(k)!.push(j)
 }
 return groups
}
function summary(k:string,js:RecordJob[]){
 const prompt=js.at(-1)!.request[0]!.prompt
 return {id:k,title:prompt.slice(0,60),projectId:prefs.project[k]??null,updatedAt:js[0]!.created*1000,preview:js[0]!.request[0]!.prompt,thumbnailUrl:null}
}
async function conversation(k:string):Promise<Conversation|null>{
 const js=grouped().get(k)
 if(!js)return null
 const messages:Conversation['messages']=[]
 for(const j of [...js].reverse()){
   const r=j.request[0]!,image=r.task==='image'
   const common={createdAt:j.created*1000,modelId:r.model,toolMode:image?'image' as const:'converse' as const,attachments:[],assets:[],error:null}
   messages.push({...common,id:'u-'+j.id,role:'user',status:'complete',text:r.prompt})
   const a=state.assets.find(a=>a.id===j.asset)
   const failed=['failed','cancelled'].includes(j.status)
   messages.push({...common,id:j.id,role:'assistant',status:failed?'error':a?'complete':'pending',error:failed?j.progress:null,durationSec:j.finished?Math.max(0,j.finished-j.created):a?.metrics?.total_s??null,generationTps:a?.metrics?.generation_tps??null,text:a&&!image?new TextDecoder().decode(await bytes(a.id)):a?'Image generated':j.progress,assets:a&&image?[await picture(a)]:[]})
 }
 return {...summary(k,js),messages}
}
async function submit(k:TaskKind,model:string,prompt:string,params:object,project:string|null,thread?:string){
 const selected=pick(k,model)
 if(selected==='auto')throw Error('No active compatible model')
 const j=await call<RecordJob>('submit',{request:{model:selected,task:task(k),prompt,params}})
 prefs.project[j.id]=project
 if(thread)prefs.links[j.id]=thread
 if(refreshing)await refreshing
 state.jobs=[j,...state.jobs.filter(x=>x.id!==j.id)]
 persist()
 return asJob(j)
}
async function send(k:string,input:SendMessageInput){
 if(input.attachments.length||input.toolMode==='analyze')throw Error('Reference input is unavailable')
 const image=input.toolMode==='image'
 await submit(image?'image':'chat',input.modelId,input.text,image?{seed:randomSeed()}: {},prefs.project[k]??null,k)
}
function randomSeed(){return crypto.getRandomValues(new Uint32Array(1))[0]!>>>1}
export function createHttpAdapter(c:HttpAdapterConfig):StudioAdapter{
 if(c.baseUrl!=='/api')throw Error('Only the same-origin Studio API is allowed')
 config=c
 return {
 mode:'http',
 subscribe(fn){listeners.add(fn);const timer=setInterval(()=>{if(!document.hidden)void refresh()},4000);return()=>{clearInterval(timer);listeners.delete(fn)}},
 chat:{
 listConversations:async()=>[...grouped()].map(([k,v])=>summary(k,v)),
 getConversation:conversation,
 async createConversation({projectId}){const k=id();prefs.project[k]=projectId;return {id:k,title:'New chat',updatedAt:Date.now(),projectId,preview:'',thumbnailUrl:null}},
 sendMessage:send,
 async retryMessage(k,jid,modelId){
  const r=jobs().find(x=>x.id===jid)!.request[0]!
  await send(k,{text:r.prompt,modelId:modelId??r.model,toolMode:r.task==='image'?'image':'converse',attachments:[]})
 },
 async deleteConversation(k){prefs.hidden.push(k);persist()}
 },
 images:{
 async generate(r){
  if(r.referenceAssetId||r.negativePrompt||r.aspectRatio!=='1:1'||r.count!==1)throw Error('Only one square text-to-image output is supported')
  return submit('image',r.modelId,r.prompt,{steps:r.steps,guidance:r.guidance,seed:r.seed??randomSeed()},r.projectId)
 },
 async createVariations(i){const a=state.assets.find(a=>a.id===i)!;return submit('image',a.request.model,a.request.prompt,{...a.request.params,seed:randomSeed()},prefs.project[a.job]??null)}
 },
 video:{async queue(){throw Error('No video worker available')}},
 library:{
 async listAssets(){const out:Asset[]=[];for(const a of state.assets)if(a.request.task==='image')out.push(await picture(a));return out},
 async updateAsset(i,p){prefs.patches[i]={...prefs.patches[i],...p};persist()},
 async removeAsset(i){prefs.patches[i]={...prefs.patches[i],saved:false};persist()}
 },
 projects:{
 async list(){return [...prefs.projects]},
 async create(name){const p={id:id(),name,createdAt:Date.now()};prefs.projects=[p,...prefs.projects];persist();return p},
 async rename(i,name){prefs.projects=prefs.projects.map(p=>p.id===i?{...p,name}:p);persist()}
 },
 jobs:{
 list:async()=>jobs().filter(j=>!prefs.cleared.includes(j.id)).map(asJob),
 async cancel(id){await call('cancel',{id});await refresh()},
 async clearFinished(){prefs.cleared=jobs().filter(j=>!['queued','running'].includes(j.status)).map(j=>j.id);persist()}
 },
 models:{
 async list(){return state.models.map((m):ModelDescriptor=>({id:m.id,name:m.name,summary:m.architecture+' · '+m.precision,engineId:m.engines[0]!,capabilities:m.tasks.map(t=>t==='language'?'chat':t==='image'?'text-to-image':t==='edit'?'image-to-image':t==='image-to-video'?'image-to-video':'text-to-video'),input:['text'],output:[m.tasks[0]==='language'?'text':m.tasks[0]==='image'?'image':'video'],availability:m.tasks.some(t=>ready(m,t))?'ready':m.active?'offline':m.installed?'standby':'unsupported',footprint:m.engines[0]==='magnitude'?'Managed by Magnitude':(m.size/1e9).toFixed(2)+' GB'}))},
 async listEngines(){return state.workers.filter(w=>w.healthy).flatMap(w=>Object.entries(w.engines).map(([id,e]):EngineDescriptor=>({id,name:id,kind:e.tasks?.['image']?'image':e.tasks?.['video']?'video':'chat',health:e.healthy?'healthy':'not-connected',planned:!e.adapter&&!e.healthy,note:[w.name,e.version].filter(Boolean).join(' · ')})))},
 getDefaults:async()=>({chat:prefs.defaults.chat===AUTO_MODEL?AUTO_MODEL:pick('chat'),image:pick('image'),video:pick('video')}),
 async setDefault(t,i){prefs.defaults[t]=i===AUTO_MODEL?AUTO_MODEL:pick(t,i);persist()}
 },
 status:{async get(){return {mode:'live',hostLabel:'Local workers',updatedAt:Date.now(),resources:state.workers.filter(w=>w.healthy).map(w=>({id:w.id,label:w.name+' · RAM',detail:w.cpu+' CPUs · '+w.concurrency+' free slots',used:w.total-w.free,total:w.total,unit:'MiB'}))}}}
 }
}


export function localSetup(){
 const worker=state.workers.find(w=>w.endpoint==='local')
 return {...state.magnitude,cpu:worker?.cpu,ram:worker?.total,
   models:state.models.filter(m=>m.engines[0]==='magnitude' && ready(m,'language'))}
}

export async function connectMagnitude(enabled:boolean,start=false){
 await call('magnitude',{enabled,start})
 if(refreshing)await refreshing
 await refresh()
}

export async function testMagnitude(model:string){
 return submit('chat',model,'Reply with a short greeting.',{},null)
}

export async function recommendMagnitude(){
 return (await call<{text:string}>('recommend')).text
}

export const getRunTelemetry = (id:string) => call<{runs:Run[]}>('telemetry_run',{id})
export const getTelemetrySummary = (since:number) => call<Summary>('telemetry_summary',{since})
export const getTelemetryPage = (since:number,offset:number) => call<RunPage>('telemetry_runs',{since,offset})
export const getDiagnostics = () => call<Diagnostics>('diagnostics')

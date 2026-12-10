import Dexie,{type Table,liveQuery} from 'dexie'
import {useSyncExternalStore} from 'react'
import {active,aid,areas,emptyState,incident,nodes,priorityRank,type Incident,type Priority,type Role,type State} from './model'
import {seed} from './seed'
import {triage,supplies,priorityOf} from './engine'
import * as cloud from './cloud'
export const demo=!cloud.connected
const localId=localStorage.getItem('aegis-device')||aid();localStorage.setItem('aegis-device',localId)
interface Job{id:string;entityId:string;operation:'create'|'update';payload:Partial<Incident>;attempts:number;createdAt:number;error?:string}
class Local extends Dexie{state!:Table<State,string>;syncQueue!:Table<Job,string>;constructor(key:string){super('aegis-v1-'+key);this.version(1).stores({state:'',syncQueue:'id,entityId,createdAt'})}}
const drafts=new Local('unbound-'+localId)
let db=demo?new Local('pune-drill'):drafts
let snapshot={state:emptyState(),loaded:false,online:navigator.onLine,server:false,role:'citizen' as Role,uid:localId,queue:[] as Job[],error:''}
const watchers=new Set<()=>void>();const bus=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('aegis-grid'):null
const publish=(p:Partial<typeof snapshot>)=>{snapshot={...snapshot,...p};watchers.forEach(fn=>fn())}
export const getState=()=>snapshot
export function useGrid(){return useSyncExternalStore(fn=>{watchers.add(fn);return ()=>{watchers.delete(fn)}},getState)}
export function notifyError(e:unknown){publish({error:e instanceof Error?e.message:String(e)})}
export const clearError=()=>publish({error:''})
let subscription:{unsubscribe:()=>void}|undefined,unlisten:(()=>void)[]=[]
const hasLanSync=()=>demo&&typeof window!=='undefined'&&typeof location!=='undefined'&&location.protocol.startsWith('http')&&typeof fetch==='function'
let lanVersion=-1,lanAvailable=true,pulling=false
async function applyRemoteState(remote:State){
 const target=db
 await target.transaction('rw',target.state,target.syncQueue,async()=>{
  const s=(await target.state.get('grid'))||remote
  const pendingIds=new Set((await target.syncQueue.toArray()).map(j=>j.entityId))
  const localPending=s.incidents.filter(i=>pendingIds.has(i.id))
  const mergedIncidents=[...localPending,...remote.incidents.filter(i=>!pendingIds.has(i.id))]
  await target.state.put({...remote,incidents:mergedIncidents},'grid')
 })
}
async function pullLanSync(){
 if(pulling||!hasLanSync()||!lanAvailable||!navigator.onLine)return
 pulling=true
 try{
  const res=await fetch('/api/sync/state',{cache:'no-store'})
  if(res.status===404){lanAvailable=false;return}
  if(!res.ok)return
  const data=await res.json() as {version:number;state:State|null}
  if(!data.state){
   const local=await db.state.get('grid')
   if(local){
    const initRes=await fetch('/api/sync/init',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({state:local})})
    if(initRes.ok){
     const initData=await initRes.json() as {version:number;state:State|null}
     lanVersion=initData.version
     if(initData.state)await applyRemoteState(initData.state)
    }
   }
   return
  }
  if(data.version!==lanVersion){
   lanVersion=data.version
   await applyRemoteState(data.state)
  }
 }catch{/* ignore transient offline/network errors */}finally{pulling=false}
}
async function pushLanState(s:State,reset=false){
 if(!hasLanSync()||!lanAvailable||!navigator.onLine)return
 try{
  const res=await fetch('/api/sync/state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({state:s,reset})})
  if(res.status===404){lanAvailable=false;return}
  if(res.ok){
   const data=await res.json() as {version:number;state:State|null}
   lanVersion=data.version
   if(data.state&&!reset)await applyRemoteState(data.state)
  }
 }catch{/* ignore transient offline/network errors */}
}
async function openDB(){const target=db;subscription?.unsubscribe();await target.transaction('rw',target.state,async()=>{if(!await target.state.get('grid'))await target.state.put(demo?seed():emptyState(),'grid')});if(target!==db)return
 subscription=liveQuery(async()=>({state:(await target.state.get('grid'))!,queue:await target.syncQueue.orderBy('createdAt').toArray()})).subscribe({next:v=>{if(target===db)publish({...v,loaded:true})},error:notifyError})}
async function modify(fn:(s:State)=>void,reset=false){const target=db;let updated:State|undefined;await target.transaction('rw',target.state,async()=>{const s=(await target.state.get('grid'))!;fn(s);updated=s;await target.state.put(s,'grid')});bus?.postMessage('refresh');if(demo&&updated)void pushLanState(updated,reset)}
export async function init(){await openDB();if(!demo){cloud.observeAuth(()=>{void attach().catch(notifyError)});setInterval(()=>{void probe()},20000)}else{publish({server:true});await pullLanSync();if(hasLanSync()&&typeof EventSource!=='undefined'){const es=new EventSource('/api/sync/events');es.onmessage=ev=>{try{const msg=JSON.parse(ev.data) as {version?:number};if(msg.version!==lanVersion)void pullLanSync()}catch{}}}}const net=()=>{publish({online:navigator.onLine,server:demo&&navigator.onLine});if(navigator.onLine){if(!demo)void cloud.ensureAuth().catch(notifyError);else void pullLanSync();void drain()}};window.addEventListener('online',net);window.addEventListener('offline',net);bus?.addEventListener('message',()=>{void drain()});let tick=0;setInterval(()=>{tick++;void drain().catch(notifyError);if(demo&&tick%3===0)void pullLanSync();if(demo&&snapshot.state.shakingDue&&snapshot.state.shakingDue<=Date.now())void finishDrill().catch(notifyError)},1000);void drain()}
let checking=false
async function probe(){if(checking||!navigator.onLine||!cloud.identity.uid)return;checking=true;let timer:ReturnType<typeof setTimeout>|undefined;try{const available=await Promise.race([cloud.checkServer(),new Promise<boolean>(resolve=>{timer=setTimeout(()=>resolve(false),6000)})]);publish({server:available})}catch{publish({server:false})}finally{clearTimeout(timer);checking=false}}
async function attach(){unlisten.forEach(fn=>fn());unlisten=[];const {uid,role}=cloud.identity;const target=uid?new Local('account-'+role+'-'+uid):drafts;db=target;publish({loaded:false,state:emptyState(),uid:uid||localId,role,server:false});await openDB();if(!uid||db!==target)return
 if(role==='citizen'){const pending=await drafts.syncQueue.toArray();if(pending.length){const saved=await drafts.state.get('grid');if(saved)await target.transaction('rw',target.state,target.syncQueue,async()=>{const s=(await target.state.get('grid'))!;for(const job of pending){const rec=saved.incidents.find(i=>i.id===job.entityId);if(rec&&!s.incidents.some(i=>i.id===rec.id))s.incidents.push({...rec,reporterId:uid});await target.syncQueue.put(job)}await target.state.put(s,'grid')});await drafts.transaction('rw',drafts.state,drafts.syncQueue,async()=>{await drafts.syncQueue.bulkDelete(pending.map(j=>j.id));const left=await drafts.syncQueue.toArray(),s=await drafts.state.get('grid');if(s){s.incidents=s.incidents.filter(i=>left.some(j=>j.entityId===i.id));await drafts.state.put(s,'grid')}})}}
 for(const key of cloud.remoteKeys){if((key==='events'||key==='resources')&&!['admin','responder'].includes(role))continue
 unlisten.push(cloud.listen(key,(rows,fresh)=>{if(db!==target)return;if(!fresh){if(key==='alerts')publish({server:false});return}publish({server:true});void target.transaction('rw',target.state,target.syncQueue,async()=>{const s=(await target.state.get('grid'))!;if(key==='incidents'){const ids=new Set((await target.syncQueue.toArray()).map(x=>x.entityId));s.incidents=[...s.incidents.filter(i=>ids.has(i.id)),...rows.filter(i=>!ids.has(i.id)) as Incident[]]}else Object.assign(s,{[key]:rows});await target.state.put(s,'grid')}).catch(notifyError)},e=>{publish({server:false});notifyError(e)}))}
 void drain()}
export async function report(input:Partial<Incident>={}){const i={...incident(input.type||'Unknown'),...input,reporterId:snapshot.uid,simulationId:demo?'pune-drill':null};i.suggestedPriority=triage(i,snapshot.state).priority;await queueChange(i.id,i,true);return i.id}
async function queueChange(id:string,patch:Partial<Incident>,create=false){const target=db;await target.transaction('rw',target.state,target.syncQueue,async()=>{const s=(await target.state.get('grid'))!;let i=s.incidents.find(x=>x.id===id);if(create&&i)return;if(!i&&!create)throw Error('Report unavailable on this device');if(create){i=patch as Incident;s.incidents.unshift(i)}else{if(patch.severityIndicators)patch={...patch,severityIndicators:[...new Set([...i!.severityIndicators,...patch.severityIndicators])]};if(patch.status==='Cancelled'&&i!.status!=='Reported')throw Error('Dispatch has started. Contact command.');Object.assign(i!,patch);i!.updatedAt=Date.now();i!.suggestedPriority=triage(i!,s).priority}await target.state.put(s,'grid');await target.syncQueue.add({id:aid(),entityId:id,operation:create?'create':'update',payload:patch,createdAt:Date.now(),attempts:0})});bus?.postMessage('refresh');setTimeout(()=>void drain(),150)}
export async function updateReport(id:string,patch:Partial<Incident>){await queueChange(id,patch)}
let syncing=false
export async function drain(){if(syncing||!snapshot.online||!navigator.onLine||(!demo&&!cloud.identity.uid))return;syncing=true;const target=db
 try{const work=await target.syncQueue.orderBy('createdAt').toArray();const failed=new Set<string>();for(const job of work){const s=await target.state.get('grid');if(!s||s.blackout||target!==db)break;if(failed.has(job.entityId))continue;const i=s.incidents.find(x=>x.id===job.entityId);if(!i)continue
 try{if(!demo)await cloud.transmit(i,job.payload,job.operation==='create');else if(hasLanSync()&&lanAvailable){const res=await fetch('/api/sync/incident',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({incident:i})});if(res.status===404)lanAvailable=false;else if(!res.ok)throw Error('Sync server error ('+res.status+')');else{const data=await res.json() as {version:number};lanVersion=data.version}}await target.transaction('rw',target.state,target.syncQueue,async()=>{const latest=(await target.state.get('grid'))!;const row=latest.incidents.find(x=>x.id===i.id);if(latest.blackout)return;if(row&&row.transmissionStatus!=='Responder acknowledged')row.transmissionStatus=demo?'Demo received':'Server received';await target.syncQueue.delete(job.id);await target.state.put(latest,'grid')})}catch(e){failed.add(i.id);await target.syncQueue.update(job.id,{attempts:job.attempts+1,error:String(e)})}}}finally{syncing=false}}
export function audit(s:State,eventType:string,id='',demoActor='demo-command'){s.events.unshift({id:aid(),incidentId:id,actorId:demo?demoActor:snapshot.uid,eventType,timestamp:Date.now()})}
export async function operate(label:string,fn:(s:State)=>void,id='',shelter=false){if(!demo&&!['admin',shelter?'shelter':'responder',...(shelter?['responder']:[])].includes(snapshot.role))throw Error('Authorized staff access required')
 const apply=(s:State)=>{fn(s);audit(s,label,id,shelter?'demo-shelter':'demo-command')};if(demo)await modify(apply);else{if(!snapshot.online||!snapshot.server)throw Error('Connect to the command server to change shared operations');const before=snapshot.state;const after=structuredClone(before);apply(after);await cloud.commitRemote(before,after)}}
export async function dispatch(id:string,unit:string,priority:Incident['confirmedPriority']){await operate('Confirmed priority and dispatched '+unit,s=>{const i=s.incidents.find(x=>x.id===id),u=s.resources.find(x=>x.id===unit);if(!i||!active(i)||!u||!u.operational||u.assignedIncidentId)throw Error('Unit or incident is no longer available');for(const old of s.resources.filter(x=>x.assignedIncidentId===id))old.assignedIncidentId=null;u.assignedIncidentId=id;u.updatedAt=Date.now();i.assignedUnits=[unit];delete i.unresourcedWarning;i.confirmedPriority=priority;i.status='Dispatched';i.transmissionStatus='Responder acknowledged';i.updatedAt=Date.now()},id)}
export async function reallocate(targetId:string,unitId:string,priority?:Priority){
 let summary={sourceId:'',sourceTitle:'',sourceUnresourced:false}
 await operate('Reallocated '+unitId+' to '+targetId,s=>{
  const target=s.incidents.find(x=>x.id===targetId),u=s.resources.find(x=>x.id===unitId)
  if(!target||!active(target))throw Error('Target incident is unavailable')
  if(!u||!u.operational)throw Error('Unit is offline or unavailable')
  if(!u.assignedIncidentId)throw Error('Unit is already unassigned; use standard dispatch')
  if(u.assignedIncidentId===target.id)throw Error('Unit is already assigned to this incident')
  const source=s.incidents.find(x=>x.id===u.assignedIncidentId)
  if(!source||!active(source))throw Error('Current assignment is not an active incident')
  const targetPriority=priority||priorityOf(target,s)
  const sourcePriority=priorityOf(source,s)
  if(priorityRank[sourcePriority]<=priorityRank[targetPriority])throw Error(`Cannot reallocate from ${sourcePriority} incident to ${targetPriority} incident`)
  for(const other of s.incidents){
   if(other.id!==source.id&&other.assignedUnits.includes(u.id))other.assignedUnits=other.assignedUnits.filter(x=>x!==u.id)
  }
  for(const old of s.resources.filter(x=>x.assignedIncidentId===target.id))old.assignedIncidentId=null
  source.assignedUnits=source.assignedUnits.filter(x=>x!==u.id)
  if(source.assignedUnits.length===0){
   if(['Dispatched','En Route','On Scene'].includes(source.status))source.status='Reported'
   source.unresourcedWarning=`${u.id} reallocated to ${target.id.slice(0,8)} (${targetPriority})`
   source.messages.push(`Unit ${u.id} was reallocated to higher-priority incident ${target.id.slice(0,8)}. Incident is left without a resource pending reassignment.`)
  }
  source.updatedAt=Date.now()
  u.assignedIncidentId=target.id
  u.updatedAt=Date.now()
  target.assignedUnits=[u.id]
  delete target.unresourcedWarning
  target.confirmedPriority=targetPriority
  target.status='Dispatched'
  target.transmissionStatus='Responder acknowledged'
  target.messages.push(`Unit ${u.id} reallocated from ${source.id.slice(0,8)} (${sourcePriority}).`)
  target.updatedAt=Date.now()
  summary={sourceId:source.id,sourceTitle:source.title,sourceUnresourced:source.assignedUnits.length===0}
 },targetId)
 return summary
}
export async function toggleResourceAvailability(unitId:string){
 await operate('Updated availability for '+unitId,s=>{
  const u=s.resources.find(x=>x.id===unitId)
  if(!u)throw Error('Resource not found')
  if(u.assignedIncidentId)throw Error('Reallocate or release this unit before taking it offline')
  u.operational=!u.operational
  u.updatedAt=Date.now()
 },unitId)
}
export async function releaseResource(unitId:string){
 await operate('Released '+unitId+' from assignment',s=>{
  const u=s.resources.find(x=>x.id===unitId)
  if(!u||!u.assignedIncidentId)throw Error('Unit is not currently assigned')
  const source=s.incidents.find(x=>x.id===u.assignedIncidentId)
  if(source){
   source.assignedUnits=source.assignedUnits.filter(x=>x!==u.id)
   if(source.assignedUnits.length===0&&active(source)){
    if(['Dispatched','En Route','On Scene'].includes(source.status))source.status='Reported'
    source.unresourcedWarning=`${u.id} unassigned by command`
    source.messages.push(`Unit ${u.id} was released from this incident. Reassignment pending.`)
   }
   source.updatedAt=Date.now()
  }
  u.assignedIncidentId=null
  u.updatedAt=Date.now()
 },unitId)
}
export async function demoAction(action:string){if(!demo)throw Error('Simulation requires local demo mode');await modify(s=>{if(action==='Reset simulation'){delete s.shakingDue;Object.assign(s,seed());return}
 if(action==='Earthquake early warning'){if(s.shakingDue)throw Error('A shaking drill is already scheduled');s.shakingDue=Date.now()+15000;s.alerts.unshift({id:aid(),type:'Earthquake',title:'Earthquake early warning drill',message:'Simulated sensor detection. Drop, cover and hold on. Exercise shaking follows in 15 seconds.',area:'Pune district',severity:'Early warning',shelter:'',agency:'NCCT Pre-Alert (Drill)',leadSeconds:15,createdAt:Date.now(),expiresAt:Date.now()+15000})}
 else if(action==='Network blackout'||action==='Restore connectivity')s.blackout=action==='Network blackout'
 else if(action==='Block road'){const keys=['0-1','0-2','0-7','0-9'];const edge=keys.find(k=>!s.hazards.some(h=>h.severity==='Blocked'&&h.affectedRoads.includes(k)));if(!edge)throw Error('All demonstration exits are already blocked');s.hazards.push({id:aid(),type:'Road blockage',location:[18.523,73.843],radius:230,severity:'Blocked',affectedRoads:[edge],createdAt:Date.now()})}
 else if(action==='Overload shelter'){s.shelters[0].occupancy=s.shelters[0].capacity;s.shelters[0].updatedAt=Date.now()}
 else if(action==='Disable unit'){const u=s.resources.find(x=>x.operational&&!x.assignedIncidentId);if(!u)throw Error('No available unit');u.operational=false}
 else if(action==='Supply shortage'){s.shelters[0].water=4;s.shelters[0].updatedAt=Date.now()}
 else if(action==='Resource shortage crisis'){
  const now=Date.now()
  s.incidents.forEach(inc=>{
   if(active(inc)&&priorityOf(inc,s)==='Critical'){inc.confirmedPriority='High';inc.severityIndicators=inc.severityIndicators.filter(x=>!/trapped|bleeding|breathing/i.test(x));if(/collapse|bleeding|breathing/i.test(inc.type))inc.type='Injured'}
  })
  const lowerActive=s.incidents.filter(inc=>active(inc)&&priorityOf(inc,s)!=='Critical')
  let idx=0
  for(const u of s.resources.filter(r=>r.operational)){
   if(u.assignedIncidentId){
    const cur=s.incidents.find(inc=>inc.id===u.assignedIncidentId)
    if(cur&&active(cur)&&priorityOf(cur,s)!=='Critical'){
     if(!cur.assignedUnits.includes(u.id))cur.assignedUnits=[u.id]
     continue
    }
   }
   let host=lowerActive.find(inc=>inc.assignedUnits.length===0)
   if(!host){
    const n=(idx+1)%nodes.length
    host={...incident(u.equipment[0]==='fire'?'Fire':u.equipment[0]==='evacuation'?'Evacuation':'Flood',now-idx*60000),id:'PNE-OPS-'+(200+idx),title:u.name+' active support task',description:'Routine lower-priority response holding unit '+u.id,area:areas[n],location:nodes[n],locationTimestamp:now,suggestedPriority:'Medium',confirmedPriority:'Medium',status:'Dispatched',transmissionStatus:'Demo received',assignedUnits:[],source:'Simulation',simulationId:'pune-drill'}
    s.incidents.push(host)
    lowerActive.push(host)
   }
   host.assignedUnits=[u.id]
   delete host.unresourcedWarning
   host.confirmedPriority=host.confirmedPriority||(idx%2===0?'Medium':'High')
   host.status='Dispatched'
   host.transmissionStatus='Responder acknowledged'
   host.updatedAt=now
   u.assignedIncidentId=host.id
   u.updatedAt=now
   idx++
  }
  const crit:Incident={...incident('Building collapse',now),id:'PNE-CRIT-'+(now%10000).toString().padStart(4,'0'),title:'Critical multi-victim collapse',description:'Structural collapse with trapped victims and severe bleeding while all relevant units are deployed.',area:'Shivajinagar',location:[18.531,73.848],locationTimestamp:now,affectedPeople:5,severityIndicators:['Trapped','Severe bleeding'],suggestedPriority:'Critical',confirmedPriority:'Critical',status:'Reported',transmissionStatus:'Demo received',assignedUnits:[],source:'Simulation',simulationId:'pune-drill'}
  s.incidents.unshift(crit)
  s.alerts.unshift({id:aid(),type:'Building collapse',title:'Resource shortage crisis',message:'Critical incident arrived with all operational units deployed. Reallocate a unit from a lower-priority incident.',area:'Shivajinagar',severity:'Emergency',shelter:'',agency:'S.H.I.E.L.D. Command',createdAt:now,expiresAt:now+3600000})
 }
 else{const i=incident(action);Object.assign(i,{area:'Shivajinagar',location:[18.531,73.848],locationTimestamp:Date.now(),simulationId:'pune-drill',source:'Simulation',transmissionStatus:'Demo received',suggestedPriority:triage(i).priority});s.incidents.unshift(i);s.alerts.unshift({id:aid(),title:action+' drill',type:action,message:'Exercise in progress. Follow local command instructions.',area:i.area,severity:'Warning',shelter:'',createdAt:Date.now(),expiresAt:Date.now()+3600000});if(action==='Building collapse')s.hazards.push({id:aid(),type:'Collapse debris',location:i.location!,radius:270,severity:'Blocked',affectedRoads:['0-1'],createdAt:Date.now()})}audit(s,action)},action==='Reset simulation')
 if(action==='Reset simulation')await db.transaction('rw',db.state,db.syncQueue,async()=>{const ids=(await db.state.get('grid'))!.incidents.map(i=>i.id);await db.syncQueue.where('entityId').noneOf(ids).delete()});if(action==='Restore connectivity')await drain()}
async function finishDrill(){await modify(s=>{if(!s.shakingDue||s.shakingDue>Date.now())return;delete s.shakingDue;const i=incident('Earthquake');Object.assign(i,{area:'Shivajinagar',location:[18.531,73.848],source:'Simulation',simulationId:'pune-drill',transmissionStatus:'Demo received',suggestedPriority:triage(i).priority});s.incidents.unshift(i);audit(s,'Simulated shaking reached Pune',i.id)})}
export const warnings=(s:State)=>s.shelters.flatMap(x=>Object.entries(supplies(x)).filter(([,hours])=>hours<x.threshold).map(([name])=>x.name+' · '+name+' below '+x.threshold+'h'))
export async function familyLocal(fn:(s:State)=>void){if(!demo)throw Error('Use the family service in connected mode');await modify(fn)}

import {active,areas,edgeId,edges,nodes,priorityRank,type Incident,type Point,type Priority,type Resource,type Shelter,type State,type ThreatLevel} from './model'
export function distance(a:Point,b:Point){const r=Math.PI/180; return 6371*2*Math.asin(Math.min(1,Math.sqrt(Math.sin((b[0]-a[0])*r/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin((b[1]-a[1])*r/2)**2)))}
export function triage(i:Incident,s?:State,now=Date.now()){const words=[i.type,...i.severityIndicators].join(' ').toLowerCase();const reasons:string[]=[];let priority:Priority='Medium'
 for(const [pattern,reason] of [[/bleeding/,'Severe bleeding reported'],[/breathing/,'Breathing difficulty reported'],[/trapped|entrapment/,'Entrapment reported'],[/collapse/,'Structural collapse reported']] as const)if(pattern.test(words))reasons.push(reason)
 if(reasons.length)priority='Critical'
 if(i.affectedPeople>=3)reasons.push('Multiple people affected')
 if(/fire|flood|unable to move|earthquake|injured/.test(words))reasons.push('Urgent assistance requested')
 if(i.type==='Unknown'||i.type==='Other emergency')reasons.push('Incomplete report requires prompt review')
 if(i.location&&s?.hazards.some(h=>distance(i.location!,h.location)<h.radius/1000))reasons.push('Nearby known hazard')
 if(i.status==='Reported'&&now-i.createdAt>30*60000)reasons.push('Waiting over 30 minutes')
 if(priority==='Medium'&&reasons.length)priority='High'
 return {priority,reasons:reasons.length?reasons:['Standard responder review']}}
export function route(start:number,end:number,state:Pick<State,'hazards'>){const costs=nodes.map(()=>Infinity),prev=nodes.map(()=>-1),seen=new Set<number>();costs[start]=0
 while(seen.size<nodes.length){let u=-1;for(let n=0;n<nodes.length;n++)if(!seen.has(n)&&(u===-1||costs[n]<costs[u]))u=n;if(u<0||!isFinite(costs[u])||u===end)break;seen.add(u)
 for(const [a,b] of edges){if(a!==u&&b!==u)continue;const v=a===u?b:a;const hazards=state.hazards.filter(h=>h.affectedRoads.includes(edgeId(a,b)));if(hazards.some(h=>h.severity==='Blocked'))continue;const c=costs[u]+distance(nodes[u],nodes[v])*(1+3*hazards.length);if(c<costs[v]){costs[v]=c;prev[v]=u}}}
 if(!isFinite(costs[end]))return [];const path=[end];while(path[0]!==start)path.unshift(prev[path[0]]);return path}
export const nearest=(p:Point)=>nodes.reduce((best,n,i)=>distance(n,p)<distance(nodes[best],p)?i:best,0)
export interface RouteStep{from:string;to:string;km:number;hazard:string|null;isFinal?:boolean}
export function shelterOptions(s:State,start:number,medical=false,accessible=false){
 const skippedReasons=s.shelters.filter(x=>{
  if(x.status==='Closed')return true
  if(x.status==='Unsafe')return true
  if(x.occupancy>=x.capacity)return true
  if(x.water<=0)return true
  return route(start,x.node,s).length===0
 }).map(x=>{
  if(x.status==='Unsafe')return `${x.name} is marked unsafe`
  if(x.status==='Closed')return `${x.name} is closed`
  if(x.occupancy>=x.capacity)return `${x.name} is full`
  if(x.water<=0)return `${x.name} has no drinking water`
  return `No passable route to ${x.name}`
 })
 return s.shelters.filter(x=>x.status==='Open'&&x.occupancy<x.capacity&&(!medical||x.medical)&&(!accessible||x.accessible)&&x.water>0).map(x=>{
  const path=route(start,x.node,s)
  const steps:RouteStep[]=path.slice(1).map((n,j)=>{
   const fromIdx=path[j]
   const h=s.hazards.find(hz=>hz.affectedRoads.includes(edgeId(fromIdx,n)))
   return {from:areas[fromIdx],to:areas[n],km:distance(nodes[fromIdx],nodes[n]),hazard:h?h.type:null}
  })
  const approachKm=distance(nodes[x.node],x.location)
  if(path.length)steps.push({from:areas[x.node],to:x.name,km:approachKm,hazard:null,isFinal:true})
  const length=path.slice(1).reduce((t,n,j)=>t+distance(nodes[path[j]],nodes[n]),0)
  const totalKm=length+approachKm
  const risks=path.slice(1).filter((n,j)=>s.hazards.some(h=>h.affectedRoads.includes(edgeId(path[j],n)))).length
  const walkMinutes=Math.max(2,Math.round((totalKm/4.8)*60+risks*3))
  const driveMinutes=Math.max(1,Math.round((totalKm/25)*60+risks*4))
  const nearbyIncident=s.incidents.some(i=>active(i)&&i.location&&distance(i.location,x.location)<1)
  const free=x.capacity-x.occupancy
  const reasons=[
   ...skippedReasons.slice(0,2),
   `${free} space${free===1?'':'s'} available`,
   ...(x.medical?['Medical facilities available']:[]),
   ...(x.accessible?['Accessible entry available']:[]),
   ...(x.generator&&x.fuel>0?['Backup generator power available']:[]),
   ...(risks===0?['No known blocked roads on suggested route']:[`${risks} route hazard warning${risks===1?'':'s'} flagged`]),
   ...(nearbyIncident?['Nearby active incident — verify site safety']:[])
  ]
  return {shelter:x,path,steps,length,totalKm,walkMinutes,driveMinutes,risks,nearbyIncident,reasons,score:totalKm+risks*4+(nearbyIncident?3:0)+x.occupancy/x.capacity*2+(x.generator&&x.fuel>0?0:2)}
 }).filter(x=>x.path.length).sort((a,b)=>a.score-b.score)
}
export function supplies(x:Shelter){return {Water:x.occupancy?x.water/(x.occupancy*x.waterRate):Infinity,Food:x.occupancy?x.food/(x.occupancy*x.foodRate):Infinity,Generator:x.generator?x.fuel/x.fuelRate:Infinity}}
export function priorityOf(i:Incident,s?:State):Priority{return i.confirmedPriority||triage(i,s).priority}
export function neededCapabilities(i:Incident){const text=[i.type,...i.severityIndicators].join(' ').toLowerCase();return [...(/fire|smoke/.test(text)?['fire']:[]),...(/injur|breath|bleed|burn|fracture/.test(text)?['medical']:[]),...(/trapped|collapse|earthquake/.test(text)?['rescue']:[]),...(/flood|evacuation/.test(text)?['evacuation']:[])]}
export function recommendations(i:Incident,s:State){const needs=neededCapabilities(i);return s.resources.filter(u=>u.operational&&!u.assignedIncidentId).map(u=>{const km=i.location?distance(u.location,i.location):null;const matched=u.equipment.filter(e=>needs.includes(e));const inGraph=i.location&&distance(nodes[nearest(i.location)],i.location)<4&&distance(nodes[nearest(u.location)],u.location)<4;const path=inGraph&&i.location?route(nearest(u.location),nearest(i.location),s):null;const roadKm=path&&path.length?path.slice(1).reduce((t,n,j)=>t+distance(nodes[path[j]],nodes[n]),0):null;const hazards=path?.slice(1).filter((n,j)=>s.hazards.some(h=>h.affectedRoads.includes(edgeId(path[j],n)))).length||0;const estimatedMinutes=roadKm!==null?Math.max(2,Math.round((roadKm/35)*60+hazards*4)):null;return {unit:u,km,roadKm,estimatedMinutes,hazards,matched,path,score:(roadKm??km??0)-matched.length*12+hazards*4}}).filter(v=>v.path===null||v.path.length).sort((a,b)=>a.score-b.score)}
export interface UnavailableUnitInfo{unit:Resource;assignedIncident?:Incident;assignedPriority:Priority|null;matched:string[];km:number|null;canReallocate:boolean;reason:string}
export function unavailableUnits(i:Incident,s:State,targetPriority:Priority=priorityOf(i,s)):UnavailableUnitInfo[]{
 const needs=neededCapabilities(i)
 return s.resources.filter(u=>!u.operational||Boolean(u.assignedIncidentId)).map(u=>{
  const assignedIncident=u.assignedIncidentId?s.incidents.find(x=>x.id===u.assignedIncidentId):undefined
  const assignedPriority=assignedIncident?priorityOf(assignedIncident,s):null
  const matched=u.equipment.filter(e=>needs.includes(e))
  const km=i.location?distance(u.location,i.location):null
  const canReallocate=Boolean(u.operational&&assignedIncident&&assignedIncident.id!==i.id&&active(assignedIncident)&&assignedPriority&&priorityRank[assignedPriority]>priorityRank[targetPriority])
  const reason=!u.operational?'Unit is offline':assignedIncident?.id===i.id?'Already assigned to this incident':canReallocate?`Assigned to lower-priority ${assignedPriority} incident — eligible for reallocation`:assignedIncident?`Assigned to ${assignedPriority} incident (equal or higher priority)`:'Unavailable'
  return {unit:u,assignedIncident,assignedPriority,matched,km,canReallocate,reason}
 }).sort((a,b)=>Number(b.canReallocate)-Number(a.canReallocate)||b.matched.length-a.matched.length||(a.km??999)-(b.km??999))
}
export function commandStatus(s:State){
 const activeIncidents=s.incidents.filter(active)
 const criticalIncidents=activeIncidents.filter(i=>priorityOf(i,s)==='Critical')
 const unassignedCritical=criticalIncidents.filter(i=>i.assignedUnits.length===0)
 const unresourcedIncidents=activeIncidents.filter(i=>i.assignedUnits.length===0&&Boolean(i.unresourcedWarning))
 const availableUnits=s.resources.filter(u=>u.operational&&!u.assignedIncidentId)
 const deployedUnits=s.resources.filter(u=>u.operational&&Boolean(u.assignedIncidentId))
 const offlineUnits=s.resources.filter(u=>!u.operational)
 const shelterShortages=s.shelters.flatMap(x=>Object.entries(supplies(x)).filter(([,hours])=>hours<x.threshold).map(([name])=>x.name+' · '+name+' below '+x.threshold+'h'))
 const shortageWarnings:string[]=[]
 if(s.resources.length>0&&availableUnits.length===0&&activeIncidents.some(i=>i.assignedUnits.length===0)){
  shortageWarnings.push(`Resource shortage: All ${deployedUnits.length} operational units are deployed (0 available)`)
 }
 for(const i of unassignedCritical){
  shortageWarnings.push(`Unassigned Critical incident: ${i.id.slice(0,8)} (${i.title} · ${i.area}) awaiting unit`)
 }
 for(const i of unresourcedIncidents){
  shortageWarnings.push(`Incident left without resource: ${i.id.slice(0,8)} (${i.title} · ${priorityOf(i,s)}) — ${i.unresourcedWarning}`)
 }
 if(availableUnits.length>0){
  const availCaps=new Set(availableUnits.flatMap(u=>u.equipment))
  for(const i of activeIncidents.filter(x=>x.assignedUnits.length===0)){
   const missing=neededCapabilities(i).filter(c=>!availCaps.has(c))
   if(missing.length)shortageWarnings.push(`Capability shortage (${missing.join(', ')}): No unassigned matching units for ${i.id.slice(0,8)} (${i.title})`)
  }
 }
 shortageWarnings.push(...shelterShortages)
 const criticalReasons:string[]=[]
 if(unassignedCritical.length>=1)criticalReasons.push(`${unassignedCritical.length} active Critical incident(s) without an assigned resource`)
 if(criticalIncidents.length>=4)criticalReasons.push(`${criticalIncidents.length} active Critical incidents exceed critical load (4+)`)
 if(s.blackout&&unassignedCritical.length>=1)criticalReasons.push('Network blackout active with unassigned Critical incidents')
 const elevatedReasons:string[]=[]
 if(criticalIncidents.length>=1)elevatedReasons.push(`${criticalIncidents.length} active Critical incident(s) under response`)
 if(unresourcedIncidents.length>=1)elevatedReasons.push(`${unresourcedIncidents.length} incident(s) left without a resource after reallocation`)
 if(s.resources.length>0&&availableUnits.length<=2)elevatedReasons.push(`Low resource reserve (${availableUnits.length} operational unit(s) available)`)
 if(shelterShortages.length>=1)elevatedReasons.push(`${shelterShortages.length} shelter supply shortage warning(s)`)
 if(s.hazards.some(h=>h.severity==='Blocked'))elevatedReasons.push('Blocked road hazard impacting response corridors')
 if(offlineUnits.length>=1)elevatedReasons.push(`${offlineUnits.length} response unit(s) offline`)
 let threatLevel:ThreatLevel='Normal'
 let threatReasons=['All critical incidents covered, resource reserves adequate, and no critical shortages active']
 if(criticalReasons.length){threatLevel='Critical';threatReasons=criticalReasons}
 else if(elevatedReasons.length){threatLevel='Elevated';threatReasons=elevatedReasons}
 return {threatLevel,threatReasons,activeIncidents,criticalIncidents,unassignedCritical,unresourcedIncidents,availableUnits,deployedUnits,offlineUnits,shortageWarnings}
}
export function duplicates(i:Incident,s:State){return s.incidents.filter(j=>{if(j.id===i.id||!active(j)||Math.abs(i.createdAt-j.createdAt)>=1800000)return false;const sameType=j.type===i.type&&i.type!=='Unknown';const sameDesc=i.description.length>8&&j.description.trim().toLowerCase()===i.description.trim().toLowerCase();if(i.location&&j.location)return distance(i.location,j.location)<0.4&&(sameType||sameDesc);const sameArea=Boolean(i.area&&j.area&&i.area!=='Location pending'&&i.area.toLowerCase()===j.area.toLowerCase());return sameArea&&(sameType||sameDesc)})}

export type Point = [number, number]
export type Priority = 'Critical' | 'High' | 'Medium'
export type ThreatLevel = 'Normal' | 'Elevated' | 'Critical'
export const priorityRank: Record<Priority, number> = { Critical: 0, High: 1, Medium: 2 }
export const stages = ['Reported','Dispatched','En Route','On Scene','Resolved'] as const
export type Stage = typeof stages[number] | 'Cancelled' | 'Merged'
export type Lang = 'en' | 'hi' | 'mr'
export type Role = 'citizen' | 'responder' | 'shelter' | 'admin'
export type Delivery = 'Saved locally' | 'Pending transmission' | 'Server received' | 'Demo received' | 'Responder acknowledged'
export interface Incident {
 id:string; reporterId:string; type:string; title:string; description:string; area:string; location:Point|null; locationAccuracy?:number; locationTimestamp?:number; battery?:number; profile?:string; contact?:string; image?:string; affectedPeople:number; severityIndicators:string[]; suggestedPriority:Priority; confirmedPriority?:Priority; status:Stage; transmissionStatus:Delivery; assignedUnits:string[]; unresourcedWarning?:string; messages:string[]; createdAt:number; updatedAt:number; source:string; simulationId:string|null; mergedInto?:string
}
export interface Resource {id:string; name:string; type:string; location:Point; equipment:string[]; personnel:number; assignedIncidentId:string|null; operational:boolean; updatedAt:number}
export interface Shelter {id:string;name:string;area:string;node:number;location:Point;capacity:number;occupancy:number;medical:boolean;accessible:boolean;generator:boolean;water:number;food:number;fuel:number;waterRate:number;foodRate:number;fuelRate:number;threshold:number;status:'Open'|'Closed'|'Unsafe';contact?:string;updatedAt:number}
export interface Hazard {id:string;type:string;location:Point;radius:number;severity:'Warning'|'Blocked';affectedRoads:string[];createdAt:number}
export interface Alert {id:string;type:string;title:string;message:string;area:string;severity:string;shelter:string;createdAt:number;expiresAt:number;agency?:string;leadSeconds?:number}
export interface Audit {id:string;incidentId:string;actorId:string;eventType:string;timestamp:number}
export interface Family {id:string;members:Record<string,{name:string;status:string;shelter:string;time:number}>}
export interface User {id:string;name:string;role:Role;preferredLanguage:Lang;contact?:string;emergencyProfile?:string}
export interface State {users:User[];incidents:Incident[]; resources:Resource[]; shelters:Shelter[]; hazards:Hazard[]; alerts:Alert[]; events:Audit[]; families:Family[]; blackout:boolean; seededAt:number; shakingDue?:number}
export const areas=['Shivajinagar','Deccan Gymkhana','Kasba Peth','Koregaon Park','Camp','Swargate','Kothrud','Aundh','Kalyani Nagar','Yerawada']
export const nodes:Point[]=[[18.531,73.848],[18.516,73.837],[18.521,73.858],[18.538,73.891],[18.513,73.873],[18.497,73.859],[18.504,73.816],[18.552,73.827],[18.548,73.902],[18.546,73.875]]
export const edges=[[0,1],[0,2],[0,7],[0,9],[1,2],[1,5],[1,6],[2,4],[2,5],[2,9],[3,4],[3,8],[3,9],[4,5],[4,9],[5,6],[6,7],[8,9]]
export const edgeId=(a:number,b:number)=>[a,b].sort((x,y)=>x-y).join('-')
export const aid=()=>{if(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function')return crypto.randomUUID();const b=new Uint8Array(16);if(typeof crypto!=='undefined'&&typeof crypto.getRandomValues==='function')crypto.getRandomValues(b);else for(let k=0;k<16;k++)b[k]=Math.floor(Math.random()*256);b[6]=(b[6]&0x0f)|0x40;b[8]=(b[8]&0x3f)|0x80;const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`}
export const active=(i:Incident)=>!['Resolved','Cancelled','Merged'].includes(i.status)
export const emptyState=(now=Date.now()):State=>({users:[],incidents:[],resources:[],shelters:[],hazards:[],alerts:[],events:[],families:[],blackout:false,seededAt:now})
export const categories=['Trapped','Injured','Severe bleeding','Difficulty breathing','Fire','Flood','Unable to move','Evacuation','Other emergency']
export const emergencyContacts=[
 {service:'National Emergency Helpline',number:'112',note:'All emergencies (Police, Fire, Medical)'},
 {service:'Disaster Management / NDRF',number:'1078',note:'Flood, collapse & evacuation support'},
 {service:'Ambulance & Medical',number:'108',note:'Critical medical transport'},
 {service:'Fire & Rescue',number:'101',note:'Fire suppression & entrapment'},
 {service:'Pune Emergency Control Room (Drill)',number:'020-25501000',note:'Local command coordination desk'}
] as const
export function incident(type:string,now=Date.now()):Incident {return {id:aid(),reporterId:'',type,title:type==='Unknown'?'QuickSOS request':type,description:'',area:'Location pending',location:null,affectedPeople:1,severityIndicators:[],suggestedPriority:'High',status:'Reported',transmissionStatus:'Saved locally',assignedUnits:[],messages:[],createdAt:now,updatedAt:now,source:'QuickSOS',simulationId:null}}

import {initializeApp} from 'firebase/app'
import {getAuth,onAuthStateChanged,signInAnonymously,signInWithEmailAndPassword,signOut} from 'firebase/auth'
import {getFirestore,doc,collection,limit,getDocsFromServer,query,where,onSnapshot,setDoc,getDocFromServer,runTransaction,type DocumentData} from 'firebase/firestore'
import type {Incident,Role,State} from './model'
const env=import.meta.env
export const connected=Boolean(env.VITE_FIREBASE_PROJECT_ID&&env.VITE_FIREBASE_API_KEY)
const app=connected?initializeApp({apiKey:env.VITE_FIREBASE_API_KEY,authDomain:env.VITE_FIREBASE_AUTH_DOMAIN,projectId:env.VITE_FIREBASE_PROJECT_ID,appId:env.VITE_FIREBASE_APP_ID}):null
const auth=app?getAuth(app):null,fire=app?getFirestore(app):null
export let identity={uid:'',role:'citizen' as Role,ready:false}
export const signIn=(email:string,password:string)=>signInWithEmailAndPassword(auth!,email,password)
export const logout=()=>signOut(auth!)
export async function checkServer(){if(!fire||!auth?.currentUser)return false;await getDocsFromServer(query(collection(fire,'alerts'),limit(1)));return true}
export const remoteKeys=['incidents','resources','shelters','hazards','alerts','events'] as const
export type RemoteKey=typeof remoteKeys[number]
const collectionName=(key:RemoteKey)=>key==='events'?'incidentEvents':key
export function observeAuth(change:()=>void){if(!auth)return;onAuthStateChanged(auth,async user=>{if(!user){identity={uid:'',role:'citizen',ready:true};change();try{await signInAnonymously(auth!)}catch{/* retry on reconnect */}return}
 const token=await user.getIdTokenResult().catch(()=>({claims:{role:'citizen'}}));if(auth?.currentUser?.uid!==user.uid)return;const role=String(token.claims.role);identity={uid:user.uid,role:['admin','responder','shelter'].includes(role)?role as Role:'citizen',ready:true};change()})}
export async function ensureAuth(){if(auth&&!auth.currentUser)await signInAnonymously(auth)}
export function listen(key:RemoteKey,receive:(rows:DocumentData[],fresh:boolean)=>void,error:(e:Error)=>void){const ref=collection(fire!,collectionName(key));const privileged=['admin','responder'].includes(identity.role);const q=key==='incidents'&&!privileged?query(ref,where('reporterId','==',identity.uid)):ref
 return onSnapshot(q,{includeMetadataChanges:true},snap=>{if(!snap.metadata.hasPendingWrites)receive(snap.docs.map(d=>({...d.data(),id:d.id})),!snap.metadata.fromCache)},error)}
export async function transmit(i:Incident,patch:Partial<Incident>,create:boolean){const ref=doc(fire!,'incidents',i.id)
 // Direct creation permits a citizen to create a previously unreadable document.

 if(create){const payload={...i,reporterId:identity.uid,assignedUnits:[],messages:[],transmissionStatus:'Server received',status:'Reported',simulationId:null};delete payload.confirmedPriority
 try{await setDoc(ref,payload);return}catch(err){const existing=await getDocFromServer(ref);if(!existing.exists()||existing.data().reporterId!==identity.uid)throw err}}
 await runTransaction(fire!,async tx=>{const snap=await tx.get(ref);if(!snap.exists())throw Error('Original report missing');const d=snap.data();const next:DocumentData={...patch,updatedAt:Date.now()};delete next.transmissionStatus;if(patch.severityIndicators)next.severityIndicators=[...new Set([...d.severityIndicators,...patch.severityIndicators])];if(patch.status==='Cancelled'&&d.status!=='Reported')throw Error('Dispatch has started. Contact command for cancellation.');tx.update(ref,next)})}
export async function commitRemote(before:State,after:State){const writes=remoteKeys.flatMap(key=>after[key].filter(a=>JSON.stringify(before[key].find(b=>a.id===b.id))!==JSON.stringify(a)).map(value=>({ref:doc(fire!,collectionName(key),value.id),before:before[key].find(b=>b.id===value.id),value})))
 await runTransaction(fire!,async tx=>{const docs=await Promise.all(writes.map(w=>tx.get(w.ref)));for(const [n,w] of writes.entries()){const old=docs[n].data();if(w.before&&(!old||Object.entries(w.before).some(([k,v])=>JSON.stringify(old[k])!==JSON.stringify(v))))throw Error('Record changed. Review the latest data and retry.');tx.set(w.ref,w.value)}})}

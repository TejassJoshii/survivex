import 'fake-indexeddb/auto'
import {beforeAll,it,expect,vi} from 'vitest'
const memory=new Map<string,string>()
vi.stubGlobal('window',{addEventListener:()=>{}})
vi.stubGlobal('localStorage',{getItem:(k:string)=>memory.get(k)||null,setItem:(k:string,v:string)=>memory.set(k,v)})
vi.stubGlobal('navigator',{onLine:true})
vi.stubGlobal('BroadcastChannel',undefined)
let grid:typeof import('../src/store')
const wait=async(fn:()=>boolean)=>{await vi.waitFor(()=>expect(fn()).toBe(true))}
beforeAll(async()=>{grid=await import('../src/store');await grid.init();await wait(()=>grid.getState().loaded)})
it('serializes concurrent assignments of one unit',async()=>{const s=grid.getState().state,u=s.resources.find(u=>u.operational&&!u.assignedIncidentId)!;const reports=s.incidents.filter(i=>i.status==='Reported').slice(0,2);const results=await Promise.allSettled(reports.map(i=>grid.dispatch(i.id,u.id,'High')));expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);await wait(()=>grid.getState().state.resources.find(r=>r.id===u.id)!.assignedIncidentId!==null);expect(grid.getState().state.incidents.filter(i=>i.assignedUnits.includes(u.id))).toHaveLength(1)})
it('keeps a queued report and all symptoms on reconnect with one identity',async()=>{await grid.demoAction('Network blackout');const id=await grid.report();await Promise.all([grid.updateReport(id,{severityIndicators:['Trapped']}),grid.updateReport(id,{severityIndicators:['Severe bleeding']})]);await grid.drain();await wait(()=>grid.getState().queue.filter(j=>j.entityId===id).length===3);const i=grid.getState().state.incidents.find(i=>i.id===id)!;expect(i.transmissionStatus).toBe('Saved locally');expect(i.severityIndicators).toEqual(expect.arrayContaining(['Trapped','Severe bleeding']));await grid.demoAction('Restore connectivity');await grid.drain();await wait(()=>!grid.getState().queue.some(j=>j.entityId===id));expect(grid.getState().state.incidents.filter(i=>i.id===id)).toHaveLength(1);expect(grid.getState().state.incidents.find(i=>i.id===id)!.transmissionStatus).toBe('Demo received')})
it('issues NCCT pre-crisis early warning drill with lead time',async()=>{await grid.demoAction('Reset simulation');await grid.demoAction('Earthquake early warning');await wait(()=>grid.getState().state.alerts.some(a=>a.severity==='Early warning'));const alert=grid.getState().state.alerts.find(a=>a.severity==='Early warning');expect(alert).toBeDefined();expect(alert?.agency).toContain('NCCT');expect(alert?.leadSeconds).toBe(15)})
it('handles resource shortage crisis by reallocating a unit without double assignment and updates threat warnings',async()=>{
 const {commandStatus}=await import('../src/engine')
 await grid.demoAction('Reset simulation')
 await grid.demoAction('Resource shortage crisis')
 await wait(()=>commandStatus(grid.getState().state).availableUnits.length===0)
 const before=grid.getState().state
 const beforeCmd=commandStatus(before)
 expect(beforeCmd.threatLevel).toBe('Critical')
 expect(beforeCmd.unassignedCritical).toHaveLength(1)
 const target=beforeCmd.unassignedCritical[0]
 const lowerSource=before.incidents.find(i=>i.assignedUnits.length>0&&(i.confirmedPriority||'Medium')==='Medium')!
 const movedUnit=lowerSource.assignedUnits[0]
 await expect(grid.reallocate(lowerSource.id,movedUnit,'Medium')).rejects.toThrow()
 const res=await grid.reallocate(target.id,movedUnit,'Critical')
 expect(res.sourceId).toBe(lowerSource.id)
 expect(res.sourceUnresourced).toBe(true)
 await wait(()=>grid.getState().state.resources.find(u=>u.id===movedUnit)!.assignedIncidentId===target.id)
 const after=grid.getState().state
 expect(after.incidents.filter(i=>i.assignedUnits.includes(movedUnit))).toHaveLength(1)
 const updatedTarget=after.incidents.find(i=>i.id===target.id)!
 const updatedSource=after.incidents.find(i=>i.id===lowerSource.id)!
 expect(updatedTarget.status).toBe('Dispatched')
 expect(updatedTarget.assignedUnits).toEqual([movedUnit])
 expect(updatedSource.status).toBe('Reported')
 expect(updatedSource.assignedUnits).toEqual([])
 expect(updatedSource.unresourcedWarning).toContain(movedUnit)
 const afterCmd=commandStatus(after)
 expect(afterCmd.threatLevel).toBe('Elevated')
 expect(afterCmd.shortageWarnings.some(w=>w.includes('Incident left without resource'))).toBe(true)
})
it('toggles availability for unassigned units and protects assigned units',async()=>{
 await grid.demoAction('Reset simulation')
 const s=grid.getState().state
 const free=s.resources.find(u=>u.operational&&!u.assignedIncidentId)!
 const busy=s.resources.find(u=>u.assignedIncidentId)!
 await expect(grid.toggleResourceAvailability(busy.id)).rejects.toThrow()
 await grid.toggleResourceAvailability(free.id)
 await wait(()=>grid.getState().state.resources.find(u=>u.id===free.id)!.operational===false)
 await grid.toggleResourceAvailability(free.id)
 await wait(()=>grid.getState().state.resources.find(u=>u.id===free.id)!.operational===true)
})

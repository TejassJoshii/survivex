import {PieChart,Pie,Cell,BarChart,Bar,XAxis,YAxis,Tooltip,ResponsiveContainer} from 'recharts'
import {active,stages} from './model'
import {priorityOf} from './engine'
import {useGrid} from './store'

function MiniRing({pct,label,value,color}:{pct:number;label:string;value:string;color:string}){
 const r=19,c=2*Math.PI*r,clamped=Math.max(0,Math.min(100,pct)),offset=c-(clamped/100)*c
 return <div className="mini-ring-card">
  <svg width="50" height="50" viewBox="0 0 50 50" aria-hidden>
   <circle cx="25" cy="25" r={r} fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="6"/>
   <circle cx="25" cy="25" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={offset} transform="rotate(-90 25 25)"/>
   <text x="25" y="28.5" textAnchor="middle" fill="#edf1f5" fontSize="10" fontWeight="600" fontFamily="IBM Plex Mono, monospace">{Math.round(clamped)}%</text>
  </svg>
  <span className="mini-ring-pill" style={{borderColor:color+'55',background:color+'1c',color}}>{value}</span>
  <small>{label}</small>
 </div>
}

export function TelemetryVisuals(){
 const {state}=useGrid()
 const activeInc=state.incidents.filter(active)
 const critActive=activeInc.filter(i=>priorityOf(i,state)==='Critical')
 const critCovered=critActive.filter(i=>i.assignedUnits.length>0).length
 const opUnits=state.resources.filter(u=>u.operational)
 const deployed=opUnits.filter(u=>Boolean(u.assignedIncidentId))
 const available=opUnits.filter(u=>!u.assignedIncidentId)
 const totalCap=state.shelters.reduce((t,s)=>t+s.capacity,0)
 const totalOcc=state.shelters.reduce((t,s)=>t+s.occupancy,0)

 const donutData=[
  {name:'Available units',value:available.length,color:'#38a88d'},
  {name:'Deployed units',value:deployed.length,color:'#58777a'},
  {name:'Offline units',value:state.resources.length-opUnits.length,color:'#7b848c'},
  {name:'Critical active',value:critActive.length,color:'#c2c7cc'}
 ].filter(d=>d.value>0)
 const safeDonut=donutData.length?donutData:[{name:'No data',value:1,color:'#4a525c'}]

 const stageBars=stages.slice(0,4).map((st,idx)=>({
  name:st.replace(' ','\u00A0'),
  count:state.incidents.filter(i=>i.status===st).length,
  fill:['#c9cfd4','#38a88d','#9ca4ab','#58777a'][idx]
 }))

 const capRows=[
  {label:'Medical',color:'#38a88d',total:state.resources.filter(u=>u.equipment.includes('medical')).length,busy:state.resources.filter(u=>u.equipment.includes('medical')&&u.assignedIncidentId).length},
  {label:'Rescue',color:'#58777a',total:state.resources.filter(u=>u.equipment.includes('rescue')).length,busy:state.resources.filter(u=>u.equipment.includes('rescue')&&u.assignedIncidentId).length},
  {label:'Fire',color:'#9ca4ab',total:state.resources.filter(u=>u.equipment.includes('fire')).length,busy:state.resources.filter(u=>u.equipment.includes('fire')&&u.assignedIncidentId).length},
  {label:'Evacuation',color:'#c9cfd4',total:state.resources.filter(u=>u.equipment.includes('evacuation')).length,busy:state.resources.filter(u=>u.equipment.includes('evacuation')&&u.assignedIncidentId).length}
 ]

 const priorityPills=[
  {label:'Critical active',count:critActive.length,color:'#38a88d'},
  {label:'High priority',count:activeInc.filter(i=>priorityOf(i,state)==='High').length,color:'#58777a'},
  {label:'Medium priority',count:activeInc.filter(i=>priorityOf(i,state)==='Medium').length,color:'#9ca4ab'},
  {label:'Resolved',count:state.incidents.filter(i=>i.status==='Resolved').length,color:'#c9cfd4'}
 ]

 return <section className="telemetry-grid" aria-label="Grid telemetry">
  <div className="panel body-stack">
   <div className="section-line"><strong>Fleet &amp; load split</strong><small style={{marginLeft:'auto'}}>Live breakdown</small></div>
   <div className="donut-split">
    <div className="donut-box">
     <ResponsiveContainer width="100%" height={132}>
      <PieChart>
       <Pie data={safeDonut} dataKey="value" innerRadius={36} outerRadius={54} paddingAngle={2} stroke="none" isAnimationActive={false}>
        {safeDonut.map(entry=><Cell key={entry.name} fill={entry.color}/>)}
       </Pie>
       <Tooltip contentStyle={{background:'#161b23',border:'1px solid rgba(255,255,255,0.12)',borderRadius:8,fontSize:12}}/>
      </PieChart>
     </ResponsiveContainer>
    </div>
    <div className="pill-legend">
     {[
      {label:'Available',val:available.length,color:'#38a88d'},
      {label:'Deployed',val:deployed.length,color:'#58777a'},
      {label:'Critical',val:critActive.length,color:'#9ca4ab'},
      {label:'Offline',val:state.resources.length-opUnits.length,color:'#c9cfd4'}
     ].map(item=><div key={item.label} className="pill-legend-bar" style={{background:item.color+'22',borderColor:item.color+'44'}}>
      <span>{item.label}</span><strong style={{color:item.color}}>{item.val}</strong>
     </div>)}
    </div>
   </div>
   <div className="mini-rings-row">
    <MiniRing pct={state.resources.length?(opUnits.length/state.resources.length)*100:0} value={`${opUnits.length}/${state.resources.length}`} label="Operational" color="#38a88d"/>
    <MiniRing pct={opUnits.length?(deployed.length/opUnits.length)*100:0} value={`${deployed.length}/${opUnits.length}`} label="Deployed" color="#58777a"/>
    <MiniRing pct={totalCap?((totalCap-totalOcc)/totalCap)*100:0} value={`${totalCap-totalOcc}`} label="Beds free" color="#9ca4ab"/>
    <MiniRing pct={critActive.length?(critCovered/critActive.length)*100:100} value={`${critCovered}/${critActive.length}`} label="Crit covered" color="#38a88d"/>
   </div>
  </div>

  <div className="panel body-stack">
   <div className="section-line"><strong>Unit utilization by role</strong><small style={{marginLeft:'auto'}}>Deployed / total</small></div>
   <div className="track-list">
    {capRows.map(row=>{
     const pct=row.total?(row.busy/row.total)*100:0
     return <div className="track-row" key={row.label}>
      <span className="track-badge" style={{background:row.color+'22',borderColor:row.color+'55'}}><i style={{background:row.color}}/></span>
      <div className="grow">
       <div className="section-line"><small>{row.label}</small><small style={{marginLeft:'auto'}}>{row.busy}/{row.total}</small></div>
       <div className="track-rail"><span className="track-fill" style={{width:Math.max(pct,row.busy?14:0)+'%',background:row.color}}/></div>
      </div>
     </div>
    })}
   </div>
   <div className="pill-stack">
    {priorityPills.map(p=><div key={p.label} className="pill-row" style={{background:p.color+'1c',borderColor:p.color+'38'}}>
     <span className="pill-dot" style={{background:p.color}}/>
     <span>{p.label}</span>
     <strong style={{marginLeft:'auto'}}>{p.count}</strong>
    </div>)}
   </div>
  </div>

  <div className="panel body-stack">
   <div className="section-line"><strong>Incidents by rescue stage</strong><small style={{marginLeft:'auto'}}>Active pipeline</small></div>
   <div className="stage-chart-box">
    <ResponsiveContainer width="100%" height={205}>
     <BarChart data={stageBars} barSize={22}>
      <XAxis dataKey="name" stroke="#8d97a6" fontSize={10} tickLine={false}/>
      <YAxis stroke="#8d97a6" fontSize={10} allowDecimals={false} tickLine={false} axisLine={false}/>
      <Tooltip cursor={{fill:'rgba(255,255,255,0.03)'}} contentStyle={{background:'#161b23',border:'1px solid rgba(255,255,255,0.12)',borderRadius:8,fontSize:12}}/>
      <Bar dataKey="count" radius={[6,6,0,0]} background={{fill:'rgba(255,255,255,0.06)',radius:6}} isAnimationActive={false}>
       {stageBars.map(entry=><Cell key={entry.name} fill={entry.fill}/>)}
      </Bar>
     </BarChart>
    </ResponsiveContainer>
   </div>
  </div>
 </section>
}

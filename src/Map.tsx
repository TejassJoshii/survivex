import {useEffect,useRef,useState} from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {renderToStaticMarkup} from 'react-dom/server'
import {Crosshair,Layers,Maximize2,Minimize2,Minus,Plus,Navigation,TriangleAlert,House,Truck,Flame,Waves,Activity,Building2,MapPin,ShieldPlus} from 'lucide-react'
import {active,areas,nodes,edges,edgeId,type Point} from './model'
import {distance} from './engine'
import {useGrid,demo} from './store'
import {Link} from 'react-router-dom'
export const kindIcon=(s:string)=>/fire/i.test(s)?Flame:/flood|water/i.test(s)?Waves:/collapse|trapped/i.test(s)?Building2:/breath|injur|bleed|medical/i.test(s)?ShieldPlus:TriangleAlert
const center:Point=[18.525,73.858]
export function OpsMap({full=false,expanded=false,onToggleExpand,path=[],position,destination}:{full?:boolean;expanded?:boolean;onToggleExpand?:()=>void;path?:number[];position?:Point|null;destination?:{point:Point;name:string}|null}){const {state,online}=useGrid();const host=useRef<HTMLDivElement>(null),map=useRef<L.Map>(),markers=useRef<L.LayerGroup>();const [tiles,setTiles]=useState(false),[layers,setLayers]=useState(false),[visible,setVisible]=useState({Incidents:true,Shelters:true,Units:true,Hazards:true})
 const routeCoords:Point[]=[]
 if(path.length){
  if(position&&distance(position,nodes[path[0]])>0.02)routeCoords.push(position)
  for(const n of path)routeCoords.push(nodes[n])
  if(destination&&distance(nodes[path[path.length-1]],destination.point)>0.02)routeCoords.push(destination.point)
 }
 const routeKey=routeCoords.map(p=>p.join(',')).join('|')
 useEffect(()=>{if(!host.current)return;const m=L.map(host.current,{zoomControl:false,attributionControl:false,scrollWheelZoom:full||expanded,minZoom:10,maxZoom:17,zoomSnap:.1}).setView(center,13);map.current=m
 const bounds:L.LatLngBoundsExpression=[[18.46,73.75],[18.59,73.966]];L.imageOverlay('/pune-schematic.svg',bounds,{interactive:false}).addTo(m)
 const fit=()=>{if(map.current!==m||!host.current?.isConnected)return;try{m.invalidateSize(false);if(routeCoords.length>1)m.fitBounds(L.latLngBounds(routeCoords),{padding:[42,42],maxZoom:15,animate:false});else m.fitBounds([[18.492,73.817],[18.557,73.901]],{padding:[10,10],animate:false})}catch{}};const resize=new ResizeObserver(fit);resize.observe(host.current);fit();markers.current=L.layerGroup().addTo(m);return ()=>{resize.disconnect();map.current=undefined;m.remove()}},[full,expanded])
 useEffect(()=>{if(!tiles||!online||state.blackout||!map.current)return;const layer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,className:'osm-tiles'}).addTo(map.current);return ()=>{layer.remove()}},[tiles,online,state.blackout,full,expanded])
 useEffect(()=>{const g=markers.current,m=map.current;if(!g||!m)return;g.clearLayers()
 const marker=(p:Point,color:string,Icon:typeof Activity,label:string,small=false)=>{const el=document.createElement('span');el.textContent=label;const size=small?20:27;L.marker(p,{title:label,icon:L.divIcon({className:'tactical-icon',html:renderToStaticMarkup(<span className={'map-symbol '+(small?'small':'')} style={{color}}><Icon size={small?12:16} strokeWidth={2.2}/></span>),iconSize:[size,size],iconAnchor:[size/2,size/2]})}).bindPopup(el).addTo(g)}
 if(!tiles||!online||state.blackout){areas.forEach((name,n)=>{L.marker([nodes[n][0]-.005,nodes[n][1]],{interactive:false,keyboard:false,icon:L.divIcon({className:'district-label',html:name.toUpperCase(),iconSize:[120,10],iconAnchor:[60,4]})}).addTo(g)});L.marker([18.519,73.847],{interactive:false,keyboard:false,icon:L.divIcon({className:'city-label',html:'PUNE',iconSize:[64,18]})}).addTo(g)}
 if(full||expanded||routeCoords.length>1)for(const [a,b] of edges)L.polyline([nodes[a],nodes[b]],{color:'#92adba',weight:1,opacity:.35,dashArray:'3 5',interactive:false}).addTo(g)
 if(visible.Hazards)state.hazards.forEach(h=>{L.circle(h.location,{radius:h.radius*1.3,color:'#e8a144',weight:1,dashArray:'5 5',fillOpacity:.095}).addTo(g);if(full||expanded||routeCoords.length>1)for(const [a,b] of edges.filter(([a,b])=>h.severity==='Blocked'&&h.affectedRoads.includes(edgeId(a,b))))L.polyline([nodes[a],nodes[b]],{color:'#ed794e',weight:3,dashArray:'4 6'}).addTo(g)})
 if(visible.Units)state.resources.forEach(u=>marker(u.location,'#6da7f2',Truck,u.name+' · '+u.id,true))
 if(visible.Shelters)state.shelters.forEach(s=>marker(s.location,'#38a88d',House,s.name+' · '+(s.capacity-s.occupancy)+' spaces',!full&&!expanded&&destination?.name!==s.name))
 if(visible.Incidents)state.incidents.filter(i=>active(i)&&i.location).forEach(i=>marker(i.location!,/flood|evacuation|power/i.test(i.type)?'#e2ad5c':'#e26460',kindIcon(i.type),i.title+' · '+i.area))
 if(routeCoords.length>1){
  L.polyline(routeCoords,{color:'#38a88d',weight:10,opacity:.24}).addTo(g)
  L.polyline(routeCoords,{color:'#4ac28d',weight:4,dashArray:'8 5',opacity:.95}).addTo(g)
  for(const n of path)L.circleMarker(nodes[n],{radius:4.5,color:'#4ac28d',fillColor:'#0a0c10',fillOpacity:1,weight:2}).bindTooltip(areas[n]).addTo(g)
 }
 if(destination){
  L.circleMarker(destination.point,{radius:18,color:'#38a88d',fillColor:'#38a88d',fillOpacity:.16,weight:2}).bindTooltip('Nearest camp: '+destination.name).addTo(g)
 }
 if(position)marker(position,'#a792eb',Navigation,'Starting location')
 if(routeCoords.length>1&&host.current?.isConnected){try{m.fitBounds(L.latLngBounds(routeCoords),{padding:[42,42],maxZoom:15,animate:false})}catch{}}
 },[state,visible,tiles,online,routeKey,position?.join(','),destination?.name,full,expanded])
 return <section className={'panel map-panel '+(expanded?'expanded':'')}><div className="panel-header"><h2><Crosshair/>Tactical map</h2><span className="region-tag"><i/>PUNE REGION</span>{onToggleExpand&&<button type="button" className="square" onClick={onToggleExpand} aria-label={expanded?'Collapse map':'Expand map'} title={expanded?'Collapse map':'Expand map'}>{expanded?<Minimize2 size={15}/>:<Maximize2 size={15}/>}</button>}{!full&&!onToggleExpand&&<Link className="square" to="/responder/map" aria-label="Expand tactical map"><Maximize2 size={15}/></Link>}{!full&&onToggleExpand&&<Link className="text-link" to="/responder/map">Full view</Link>}</div><div className={'map-frame '+(full?'full':expanded?'expanded':'')}><div className="map-host" ref={host}/><div className="map-plate"><span className="dot green"/> {demo?'SIMULATION MAP':'REGIONAL MAP'}</div><div className="map-controls"><button aria-label="Zoom in" onClick={()=>map.current?.zoomIn()}><Plus/></button><button aria-label="Zoom out" onClick={()=>map.current?.zoomOut()}><Minus/></button><button aria-label="Reset map view" onClick={()=>{if(routeCoords.length>1)map.current?.fitBounds(L.latLngBounds(routeCoords),{padding:[42,42],maxZoom:15});else map.current?.fitBounds([[18.492,73.817],[18.557,73.901]])}}><Crosshair/></button></div><button className="layer-toggle" aria-label="Map layers" onClick={()=>setLayers(!layers)}><Layers size={15}/></button>{layers&&<div className="layer-panel">{Object.entries(visible).map(([key,on])=><label key={key}><input type="checkbox" checked={on} onChange={()=>setVisible({...visible,[key]:!on})}/>{key}</label>)}<label><input type="checkbox" checked={tiles} onChange={()=>setTiles(!tiles)}/>OpenStreetMap</label></div>}<span className="map-credit">{tiles&&online&&!state.blackout?<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>:'Local schematic · training use'}</span></div><div className="legend">{[['red','Incident'],['blue','Response unit'],['green','Shelter'],['amber','Hazard zone']].map(([color,label])=><span key={label}><i className={'dot '+color}/>{label}</span>)}{routeCoords.length>1&&<span><i className="dot green"/>Evacuation route</span>}</div>{(full||expanded)&&<p className="map-note"><MapPin size={14}/> Map updated {new Date(Math.max(state.seededAt,...state.hazards.map(h=>h.createdAt))).toLocaleString()}. Confirm conditions with local authorities.</p>}</section>}

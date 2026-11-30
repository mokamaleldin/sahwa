"use client";
import {useMemo,useState,type KeyboardEvent} from "react";
import {ArrowRight,ArrowLeft,MapPin,MessageCircle,ZoomIn,ZoomOut} from "lucide-react";
import {Link} from "../../lib/navigation";
import {universities} from "../../data/universities";
import provinceData from "../../data/turkey-map.json";
import {makeProjection,provincePath,MAP_WIDTH,MAP_HEIGHT,type Province} from "../../lib/universityMap";

const provinces:Province[]=provinceData;
const locations=universities.flatMap(university=>university.campuses.map(campus=>({...campus,key:university.id+"-"+campus.id,university})));
const cities=[...new Set(universities.map(u=>u.provinceId))].map(id=>{
 const members=universities.filter(u=>u.provinceId===id),campuses=locations.filter(l=>l.university.provinceId===id);
 return {id,title:members[0].city,universities:members,campuses,lon:campuses.reduce((n,p)=>n+p.lon,0)/campuses.length,lat:campuses.reduce((n,p)=>n+p.lat,0)/campuses.length};
});
function keyActivate(e:KeyboardEvent<SVGGElement>,action:()=>void){if(e.key==="Enter"||e.key===" "){e.preventDefault();action();}}
export default function UniversityMap(){
 const [cityId,setCityId]=useState<number|null>(null),[campusKey,setCampusKey]=useState<string|null>(null);
 const city=cities.find(c=>c.id===cityId),selected=city?.campuses.find(c=>c.key===campusKey);
 const project=useMemo(()=>makeProjection(city?.campuses||[],!city),[city]);
 const shapes=useMemo(()=>provinces.map(p=>({id:p.id,d:provincePath(p,project)})),[project]);
 function openCity(id:number){setCityId(id);setCampusKey(null);}
 function reset(){setCityId(null);setCampusKey(null);}
 const markerClass="cursor-pointer outline-none focus-visible:[&>circle]:stroke-[#D6AD63] focus-visible:[&>circle]:stroke-[4px]";
 return <section className="section-card overflow-hidden" aria-label="خريطة جامعات صحوة">
  <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-7 py-4 border-b border-[#752026]/10">
   <div><p className="text-xs text-[#765C5E] mb-1">مجتمعات صحوة</p><h2 className="font-heading text-lg sm:text-xl font-bold text-[#752026]">{city?city.title:"تركيا"}</h2></div>
   <button type="button" onClick={city?reset:()=>openCity(cities[0].id)} className="tap-target inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#752026]/20 text-[#752026] text-sm hover:bg-[#752026]/5 focus-visible:outline focus-visible:outline-[#752026]">{city?<ZoomOut size={17}/>:<ZoomIn size={17}/>} {city?"خريطة تركيا":"استكشف "+cities[0].title}</button>
  </div>
  <div className="grid lg:grid-cols-[minmax(0,1fr)_280px]">
   <div className="relative bg-[#E6E9E5] overflow-hidden border-b lg:border-b-0 lg:border-l border-[#752026]/10">
    <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} className="block w-full min-h-[190px]" role="group" aria-label={city?"خريطة "+city.title+" — اختر نقطة الجامعة":"خريطة تركيا — اختر المدينة"}>
     <title>{city?"الجامعات في "+city.title:"خريطة تركيا"}</title>
     <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="#E6E9E5"/>
     <g fillRule="evenodd" stroke="#c9bdaf" strokeWidth={city?0.8:0.75} strokeLinejoin="round">
      {shapes.map(p=><path key={p.id} d={p.d} fill={city?(p.id===city.id?"#F4EDE2":"#e9e2d7"):(cities.some(c=>c.id===p.id)?"#D6AD63":"#F4EDE2")} onClick={!city&&cities.some(c=>c.id===p.id)?()=>openCity(p.id):undefined} className={!city&&cities.some(c=>c.id===p.id)?"cursor-pointer":undefined}/>)}
     </g>
     {!city&&<text x="500" y="225" textAnchor="middle" fontSize="26" fill="#947C6D" opacity=".7" aria-hidden="true">تركيا</text>}
     {city?city.campuses.map((p,i)=>{const [x,y]=project(p.lon,p.lat),active=selected?.key===p.key;return <g key={p.key} role="button" tabIndex={0} aria-label={p.university.name+" — "+p.name} aria-pressed={active} className={markerClass} transform={`translate(${x} ${y})`} onClick={()=>setCampusKey(p.key)} onKeyDown={e=>keyActivate(e,()=>setCampusKey(p.key))}>
       <circle r="25" fill={active?"#D6AD63":"#752026"} opacity={active ? .32 : .12}/><circle r="15" fill={active?"#350E15":"#752026"} stroke="#fff" strokeWidth="2.5"/><text textAnchor="middle" y="5" fontSize="15" fontWeight="700" fill="#fff" pointerEvents="none">{i+1}</text>
     </g>}):cities.map(c=>{const [x,y]=project(c.lon,c.lat);return <g key={c.id} role="button" tabIndex={0} aria-label={c.title+"، "+c.universities.length+" جامعات"} className={markerClass} onClick={()=>openCity(c.id)} onKeyDown={e=>keyActivate(e,()=>openCity(c.id))} transform={`translate(${x} ${y})`}>
       <circle r="27" fill="#752026" opacity=".13"/><circle r="17" fill="#752026" stroke="white" strokeWidth="2.5"/><text textAnchor="middle" y="5" fontSize="15" fontWeight="700" fill="white" pointerEvents="none">{c.universities.length}</text><rect x="-56" y="-51" width="112" height="25" rx="12" fill="#350E15"/><text y="-34" textAnchor="middle" fontSize="15" fill="#fff" pointerEvents="none">{c.title}</text>
     </g>})}
    </svg>
    <div className="absolute bottom-2 right-3 text-[10px] text-[#765C5E] bg-[#F2E9E2]/90 rounded px-2 py-1"><a href="https://github.com/alpers/Turkey-Maps-GeoJSON" target="_blank" rel="noopener noreferrer" className="underline">بيانات الحدود</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">© OpenStreetMap</a></div>
   </div>
   <aside className="p-4 sm:p-5 bg-white/40">
    {!city?<><p className="text-sm text-[#765C5E] mb-3">اختر مدينة على الخريطة أو من القائمة.</p>{cities.map(c=><button type="button" key={c.id} onClick={()=>openCity(c.id)} className="w-full text-right flex items-center justify-between p-3 rounded-xl border border-[#752026]/15 hover:bg-[#752026]/5 focus-visible:outline focus-visible:outline-[#752026]"><span className="flex items-center gap-2"><MapPin size={19} className="text-[#752026]"/><span><strong className="block text-[#752026]">{c.title}</strong><small className="text-[#765C5E]">{c.universities.length} جامعات · {c.campuses.length} مواقع جامعية</small></span></span><ArrowLeft size={16}/></button>)}<div className="mt-4 space-y-1">{universities.map(u=><Link key={u.id} to={"/universities/"+u.id} className="flex items-center justify-between px-2 py-2 text-sm text-[#752026] hover:underline">{u.name}<ArrowLeft size={14}/></Link>)}</div></>:<>
     <button type="button" onClick={reset} className="inline-flex items-center gap-2 text-sm text-[#765C5E] hover:text-[#752026] mb-3"><ArrowRight size={16}/> جميع المدن</button>
     <p className="text-sm text-[#765C5E] mb-3">اختر موقع جامعتك.</p>
     <div className="space-y-2">{city.campuses.map((p,i)=><button type="button" key={p.key} aria-pressed={selected?.key===p.key} onClick={()=>setCampusKey(p.key)} className={`w-full text-right flex items-center gap-3 p-3 rounded-xl border transition-colors focus-visible:outline focus-visible:outline-[#752026] ${selected?.key===p.key?"border-[#752026] bg-[#752026]/5":"border-[#752026]/10 hover:border-[#752026]/30"}`}><span className="w-7 h-7 flex-none rounded-full bg-[#752026] text-white grid place-items-center text-sm">{i+1}</span><span><strong className="block text-sm text-[#752026]">{p.university.name}</strong><small className="text-[#765C5E]">{p.name}</small></span></button>)}</div>
     {selected&&<div className="mt-4 pt-4 border-t border-[#752026]/15" aria-live="polite"><p className="text-sm text-[#752026] font-bold mb-3">صحوة {selected.university.name.replace("جامعة ","")}</p><a href={selected.university.whatsappGroup} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-lg bg-[#752026] text-white py-3 text-sm font-medium hover:bg-[#350E15]"><MessageCircle size={18}/>انضم إلى المجموعة</a><Link to={"/universities/"+selected.university.id} className="flex items-center justify-center gap-2 text-[#752026] text-sm py-3">صفحة الجامعة <ArrowLeft size={14}/></Link></div>}
    </>}
   </aside>
  </div>
 </section>;
}

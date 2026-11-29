"use client";
import { useEffect,useState } from "react";
import { teamRequest } from "../../lib/team";
type Snapshot = Record<string,unknown> | null;
type Entry = { id:string; actor:string; action:string; createdAt:string; details:{name?:string;title?:string;before?:Snapshot;after?:Snapshot;recordId?:string} };
const labels:Record<string,string>={name:"الجهة",kind:"نوع الجهة",reason:"التفاصيل",link:"الرابط",title:"اسم الفعالية",eventDate:"التاريخ",responsibleId:"المسؤول",attendance:"الحضور",notes:"الملاحظات",progress:"الحالة",audience:"الجمهور",ownerId:"المكلف",access:"صلاحيات الأعضاء",university:"الجامعة",sector:"القطاع",team:"الفريق"};
const actions:Record<string,string>={create:"إضافة",edit:"تعديل",delete:"حذف",access:"تعديل الصلاحيات"};
function flatten(s:Snapshot|undefined):Record<string,unknown>{
  if(!s)return {};
  const {details,...rest}=s;
  return {...rest,...(details && typeof details==="object" ? details : {})};
}
function display(v:unknown):string {
  if(v===undefined||v===null||v==="")return "—";
  if(typeof v==="object")return JSON.stringify(v,null,2);
  return String(v);
}
export default function DomainHistory({domain,showHeading=true}:{domain:"relations"|"events";showHeading?:boolean}){
  const [rows,setRows]=useState<Entry[]|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{const controller=new AbortController();teamRequest<{history:Entry[]}>({signal:controller.signal},"/api/"+domain+"?view=history").then(d=>setRows(d.history)).catch(e=>{if(!controller.signal.aborted)setError(e.message||"تعذر تحميل السجل.");});return()=>controller.abort();},[domain]);
  return <section className="platform-card mb-5">{showHeading&&<h2 className="font-heading text-xl">سجل التغييرات</h2>}<p className="platform-muted mb-3">آخر 200 عملية ضمن نطاق صلاحياتك.</p>
    {error&&<p role="alert" className="team-error">{error}</p>}
    {!rows&&!error&&<p>جارٍ التحميل…</p>}
    {rows?.length===0&&<p>لا توجد تغييرات مسجلة.</p>}
    {rows?.map(r=>{const before=flatten(r.details.before),after=flatten(r.details.after);const keys=[...new Set([...Object.keys(before),...Object.keys(after)])].filter(k=>JSON.stringify(before[k])!==JSON.stringify(after[k]));return <details className="platform-details mb-2" key={r.id}><summary>{actions[r.action.split(".")[1]]||r.action} — {r.details.name||r.details.title||"سجل"} · {r.actor} · {new Date(r.createdAt).toLocaleString("ar-EG",{timeZone:"Europe/Istanbul"})}</summary><div>{keys.length? <div style={{overflowX:"auto"}}><table style={{width:"100%",tableLayout:"fixed",textAlign:"right"}}><thead><tr><th>الحقل</th><th>قبل</th><th>بعد</th></tr></thead><tbody>{keys.map(k=><tr key={k}><th>{labels[k]||k}</th><td style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",padding:8}}>{display(before[k])}</td><td style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",padding:8}}>{display(after[k])}</td></tr>)}</tbody></table></div>:<p className="platform-muted">لا تتوفر تفاصيل قبل وبعد لهذه العملية القديمة أو لم تتغير البيانات.</p>}</div></details>;})}
  </section>;
}

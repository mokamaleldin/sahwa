"use client";
import {useEffect,useState,type ChangeEvent} from "react";
import {teamRequest} from "../../lib/team";
export default function CertificateTemplateSettings(){
 const [editable,setEditable]=useState(false),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 useEffect(()=>{const c=new AbortController();void teamRequest<{template:unknown;canEdit:boolean}>({signal:c.signal},"/api/achievement-certificate-template").then(r=>{setEditable(r.canEdit);setReady(Boolean(r.template));}).catch(()=>{});return()=>c.abort();},[]);
 async function upload(e:ChangeEvent<HTMLInputElement>){const f=e.target.files?.[0];e.target.value="";if(!f)return;setMessage("");if(f.type!=="image/png"||f.size>2*1024*1024){setMessage("اختر قالب PNG بحجم أقل من 2 ميغابايت.");return;}setBusy(true);try{const url=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(f);});await teamRequest({method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({template:url})},"/api/achievement-certificate-template");setReady(true);setMessage("تم اعتماد قالب الشهادات.");}catch(e){setMessage(e instanceof Error?e.message:"تعذر اعتماد القالب.");}finally{setBusy(false);}}
 if(!editable)return null;
 return <details className="platform-card mb-4"><summary className="font-heading cursor-pointer">قالب الشهادات {ready?"— معتمد":"— يحتاج رفع القالب"}</summary><p className="platform-muted mt-2">ارفع قالب صحوة الفارغ المستخرج من الشهادة الأصلية بصيغة PNG مرة واحدة، دون أسماء أو تاريخ. يُستخدم تلقائيًا في شهادات جميع المتطوعين.</p><label className="team-field mt-3"><span>{busy?"جارٍ اعتماد القالب…":"رفع قالب الشهادة"}</span><input type="file" accept="image/png" disabled={busy} onChange={upload}/></label>{message&&<p role="status" className="mt-2">{message}</p>}</details>;
}

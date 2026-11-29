"use client";
export interface DynamicField {id:string;label:string;description?:string;type:string;required:boolean;options?:string[]}
export async function fileValue(file:File){
 if(!file.size)return null;
 if(file.size>512000)throw new Error("حجم الملف الأقصى 500 كيلوبايت.");
 const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=()=>reject(new Error("تعذر قراءة الملف."));reader.readAsDataURL(file);});
 return {name:file.name,type:file.type,data};
}
export async function readDynamicFields(fields:DynamicField[],data:FormData){
 return Object.fromEntries(await Promise.all(fields.map(async f=>[f.id,f.type==="file"?await fileValue(data.get(f.id) as File):f.type==="multi_select"?data.getAll(f.id).map(String):String(data.get(f.id)||"")])));
}
export default function DynamicFormFields({fields,disabled=false}:{fields:DynamicField[];disabled?:boolean}){
 return <>{fields.map(f=><label className="team-field" key={f.id}><span>{f.label} {!f.required&&<small>اختياري</small>}</span>{f.description&&<small className="platform-muted">{f.description}</small>}
 {f.type==="long_text"?<textarea name={f.id} required={f.required} maxLength={3000} disabled={disabled}/>:["select","multi_select"].includes(f.type)?<select name={f.id} multiple={f.type==="multi_select"} defaultValue={f.type==="multi_select"?[]:""} required={f.required} disabled={disabled}>{f.type==="select"&&<option value="">اختر</option>}{f.options?.map(o=><option key={o}>{o}</option>)}</select>:<input name={f.id} type={["number","date","url","file"].includes(f.type)?f.type:"text"} step={f.type==="number"?"any":undefined} accept={f.type==="file"?"application/pdf,image/jpeg,image/png,image/webp":undefined} required={f.required} disabled={disabled}/>}</label>)}</>;
}
export function AttachmentLink({value}:{value:unknown}){
 if(!value||typeof value!=="object"||!("data" in value)||!("type" in value)||!("name" in value))return null;
 const {data,type,name}=value as {data:string;type:string;name:string};
 return <button type="button" className="team-text-button" onClick={()=>{const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type}));const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}>تنزيل {name}</button>;
}

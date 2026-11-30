"use client";
import {useEffect,useRef,useState,type ChangeEvent} from "react";
import Link from "next/link";
import {Download,Printer} from "lucide-react";
import {teamRequest} from "../../lib/team";
import {jpegCertificatePdf} from "../../lib/certificatePdf";
type Props={name:string;title:string;date:string;role:string;unit:string;female:boolean;kind:"event"|"honor"|"level"|"appreciation";back:string};
const W=2480,H=1754,COLOR="#803238";
const loadImage=(src:string)=>new Promise<HTMLImageElement>((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error("تعذر قراءة الصورة."));im.src=src;});
export default function ContributionCertificate({name,title,date,role,female,kind,back}:Props){
 const canvas=useRef<HTMLCanvasElement>(null),[template,setTemplate]=useState<string|null>(null),[photo,setPhoto]=useState<string|null>(null),[loading,setLoading]=useState(true),[ready,setReady]=useState(false),[error,setError]=useState("");
 useEffect(()=>{const c=new AbortController();void teamRequest<{template:{data:string}|null}>({signal:c.signal},"/api/achievement-certificate-template").then(r=>setTemplate(r.template?.data||null)).catch(e=>{if(!c.signal.aborted)setError(e.message);}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();},[]);
 useEffect(()=>{if(!template||loading)return;let cancelled=false;setReady(false);void (async()=>{try{
  await document.fonts.load('400 72px "IBM Plex Sans Arabic"');
  const [bg,portrait]=await Promise.all([loadImage(template),photo?loadImage(photo):Promise.resolve(null)]);
  if(cancelled)return;const ctx=canvas.current?.getContext("2d");if(!ctx)return;
  ctx.fillStyle="#fff";ctx.fillRect(0,0,W,H);ctx.drawImage(bg,0,0,W,H);
  ctx.fillStyle=COLOR;ctx.textAlign="center";ctx.textBaseline="middle";ctx.direction="rtl";
  const line=(text:string,x:number,y:number,px:number,max:number,underline=false)=>{
    let size=px;ctx.font=size+'px "IBM Plex Sans Arabic", Arial, sans-serif';while(ctx.measureText(text).width>max&&size>30){size-=2;ctx.font=size+'px "IBM Plex Sans Arabic", Arial, sans-serif';}
    ctx.fillText(text,x,y,max);if(underline){const width=Math.min(max,ctx.measureText(text).width);ctx.strokeStyle=COLOR;ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(x-width/2,y+size*.55);ctx.lineTo(x+width/2,y+size*.55);ctx.stroke();}
  };
  line("تتقدم أسرة صحوة بخالص الشكر والتقدير إلى "+(female?"المتطوعة":"المتطوع"),W/2,H*.451,73,W*.76);
  line(name,W/2,H*.548,99,W*.72,true);
  if(kind==="appreciation"){
   line(female?"تقديرًا لجهودها القيّمة وعطائها المميز في دعم وتنظيم":"تقديرًا لجهوده القيّمة وعطائه المميز في دعم وتنظيم",W/2,H*.664,71,W*.77);
   line("أنشطة صحوة متمنّين "+(female?"لها":"له")+" مزيدًا من النجاح والإبداع",W/2,H*.725,71,W*.77);
  }else{
   line(kind==="event"?"تقديرًا لجهود"+(female?"ها":"ه")+" في "+(role==="lead"?"قيادة":"تنظيم")+" فعالية":kind==="honor"?"تقديرًا للعطاء المتميز بمناسبة الحصول على":"تقديرًا لمسيرة العطاء الموثقة وبلوغ مستوى",W/2,H*.65,66,W*.77);
   line(title,W/2,H*.714,76,W*.75);
   line("جزا"+(female?"كِ":"كَ")+" الله خيرًا وبارك في عطائك",W/2,H*.775,48,W*.7);
  }
  const [y,m,d]=date.split("-");line("التاريخ: "+[d,m,y].join("/").replace(/[0-9]/g,c=>"٠١٢٣٤٥٦٧٨٩"[Number(c)]),W*.772,H*.837,56,W*.25,true);
  if(portrait){const x=W*.24,y=H*.864,r=H*.07;ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.clip();const scale=Math.max(r*2/portrait.width,r*2/portrait.height);ctx.drawImage(portrait,x-portrait.width*scale/2,y-portrait.height*scale/2,portrait.width*scale,portrait.height*scale);ctx.restore();ctx.beginPath();ctx.arc(x,y,r+3,0,Math.PI*2);ctx.strokeStyle="#bc914e";ctx.lineWidth=5;ctx.stroke();}
  if(!cancelled){setReady(true);setError("");}
 }catch(e){if(!cancelled)setError(e instanceof Error?e.message:"تعذر إعداد الشهادة.");}})();return()=>{cancelled=true;};},[template,loading,photo,name,title,date,role,female,kind]);
 async function download(){try{if(!canvas.current||!ready)return;const jpeg=await new Promise<Blob>((resolve,reject)=>canvas.current!.toBlob(b=>b?resolve(b):reject(Error("تعذر إنشاء الملف.")),"image/jpeg",.97));const pdf=jpegCertificatePdf(new Uint8Array(await jpeg.arrayBuffer()),W,H),url=URL.createObjectURL(pdf);const a=document.createElement("a");a.href=url;a.download="صحوة - شهادة "+name.replace(/[\\/:*?"<>|]/g,"")+".pdf";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),30000);}catch(e){setError(e instanceof Error?e.message:"تعذر تنزيل الشهادة.");}}
 async function choosePhoto(e:ChangeEvent<HTMLInputElement>){const file=e.target.files?.[0];e.target.value="";if(!file)return;if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){setError("اختر صورة JPG أو PNG أو WebP أقل من 5 ميغابايت.");return;}const reader=new FileReader();reader.onload=()=>setPhoto(String(reader.result));reader.onerror=()=>setError("تعذر قراءة الصورة.");reader.readAsDataURL(file);}
 return <><div className="flex flex-wrap items-center gap-2 mb-4"><Link href={back} className="team-button team-button-secondary">العودة</Link><button type="button" className="team-button" disabled={!ready} onClick={()=>void download()}><Download size={17}/>تنزيل PDF</button><button type="button" className="team-button team-button-secondary" disabled={!ready} onClick={()=>window.print()}><Printer size={17}/>طباعة</button></div>
 {error&&<p className="team-error" role="alert">{error}</p>}{loading?<p className="platform-muted">جارٍ تجهيز الشهادة…</p>:!template?<section className="platform-card"><h2 className="font-heading">قالب الشهادة لم يُعتمد بعد</h2><p>يرفع حساب الإدارة القالب الأصلي مرة واحدة من صفحة التقدير والإنجازات، ثم تصبح الشهادات جاهزة للتنزيل.</p></section>:<><section className="platform-card mb-4"><label className="team-field"><span>صورة صاحب الشهادة (اختيارية)</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={choosePhoto}/></label>{photo&&<button type="button" className="team-text-button" onClick={()=>setPhoto(null)}>إزالة الصورة</button>}<p className="platform-muted text-xs mt-1">تضاف الصورة إلى الشهادة على جهازك فقط، ولا تُرفع إلى قاعدة البيانات.</p></section><canvas ref={canvas} id="sahwa-contribution-certificate" width={W} height={H} className="block w-full max-w-5xl mx-auto rounded-md shadow-sm bg-white" aria-label={"شهادة شكر وتقدير باسم "+name}/></>}
 <style>{`@media print{@page{size:A4 landscape;margin:0}body *{visibility:hidden!important}#sahwa-contribution-certificate{visibility:visible!important;position:absolute;inset:0;width:297mm;height:210mm;max-width:none;margin:0;border-radius:0;box-shadow:none;print-color-adjust:exact;-webkit-print-color-adjust:exact}}`}</style></>;
}

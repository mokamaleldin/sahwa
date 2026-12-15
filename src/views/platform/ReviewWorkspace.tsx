"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, LockKeyhole, Search } from "lucide-react";
import { normalizeSearch } from "../../../shared/team-options.js";
import TeamDialog from "../../components/Team/TeamDialog";
import { teamRequest } from "../../lib/team";

type Complaint = { id:string; createdAt:string; sender:string|null; subject:string; details:string };
type Warning = { createdAt:string; actor:string; reason:string };
type Person = { id:string; name:string; university:string; editable:boolean; revision:number; warnings:Warning[] };
const time = (v:string) => new Date(v).toLocaleString("ar-EG",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Istanbul"});
const warningsUrl = "/api/review?view=warnings";

function useList<T>(view:"complaints"|"warnings") {
  const [data,setData] = useState<T>();
  const [error,setError] = useState("");
  const [refresh,setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    teamRequest<T>({signal:controller.signal},"/api/review?view="+view).then(setData).catch(e => {
      if (!controller.signal.aborted) setError(e.message);
    });
    return () => controller.abort();
  }, [view,refresh]);
  return {data,error,reload:()=>{setData(undefined);setError("");setRefresh(n=>n+1);}};
}

function Loading({error,reload}:{error:string;reload:()=>void}) {
  return error ? <p role="alert" className="team-error">{error} <button className="team-text-button" onClick={reload}>إعادة المحاولة</button></p>
    : <p role="status" className="platform-muted">جارٍ التحميل…</p>;
}

export function Complaints() {
  const {data,error,reload} = useList<{complaints:Complaint[]}>("complaints");
  if (!data) return <Loading error={error} reload={reload}/>;
  return <section>
    <h1 className="font-heading text-2xl text-brand-primary">الشكاوى والتظلمات</h1>
    <p className="platform-muted flex items-center gap-2 mb-5 mt-2"><LockKeyhole size={15}/>سجل خاص بالمراجعة. لا تشارك تفاصيل الشكاوى خارج المجلس.</p>
    {!data.complaints.length && <p className="platform-empty">لا توجد شكاوى متاحة لك حاليًا.</p>}
    <div className="platform-list">
      {data.complaints.map(c => <details className="platform-card review-case" key={c.id}>
        <summary className="cursor-pointer">
          <span className="text-brand-primary font-heading">{c.subject}</span>
          <time className="platform-muted inline-block mx-3" dateTime={c.createdAt}>{time(c.createdAt)}</time>
        </summary>
        {c.sender && <p className="mt-3">مقدّم الشكوى · {c.sender}</p>}
        <div className="whitespace-pre-wrap mt-3 leading-8">{c.details}</div>
      </details>)}
    </div>
  </section>;
}

function WarningDialog({person,index,close,saved}:{
  person:Person; index:number; close:()=>void; saved:(message:string)=>void;
}) {
  const current = person.warnings[index];
  const [confirmRevoke,setConfirmRevoke] = useState(false);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const number = ["الأول","الثاني","الثالث"][index];
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (current && !confirmRevoke)) return;
    const reason = new FormData(event.currentTarget).get("reason");
    setBusy(true);
    setError("");
    try {
      await teamRequest({method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id:person.id,revision:person.revision,operation:current?"revoke":"issue",reason})},warningsUrl);
      saved(current ? "تم إلغاء الإنذار "+number+"." : "تم تسجيل الإنذار "+number+" دون تغيير حالة الحساب.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّر حفظ الإنذار.");
      setBusy(false);
    }
  }
  return <TeamDialog title={"الإنذار "+number} onClose={close} busy={busy}>
    <form onSubmit={submit} className="team-form-body platform-form">
      <div><h3 className="font-heading text-lg">{person.name}</h3><p className="platform-muted">{person.university}</p></div>
      {current && <div className="platform-item review-case">
        <p className="platform-muted">{current.actor} · {time(current.createdAt)}</p>
        <p className="whitespace-pre-wrap mt-2">{current.reason}</p>
      </div>}
      {(!current || confirmRevoke) && <>
        <label className="team-field"><span>{current ? "سبب إلغاء الإنذار" : "سبب الإنذار"} *</span>
          <textarea name="reason" required maxLength={500} placeholder="اكتب السبب دون ذكر أسماء أصحاب الشكاوى أو نقل نص الشكوى."/>
        </label>
        <p className="platform-muted">هذا تسجيل داخلي فقط. لا يُرسل إشعارًا ولا يغيّر حالة الحساب.</p>
      </>}
      {error && <p role="alert" className="team-error">{error}</p>}
      <div className="team-dialog-footer">
        {!current || confirmRevoke ? <button className="team-button" disabled={busy}>{busy?"جارٍ الحفظ…":current?"تأكيد الإلغاء":"تأكيد تسجيل الإنذار"}</button>
          : index===person.warnings.length-1 && <button className="team-button team-button-secondary" type="button" onClick={()=>setConfirmRevoke(true)}>إلغاء آخر إنذار</button>}
        <button className="team-text-button" disabled={busy} type="button" onClick={close}>إغلاق</button>
      </div>
    </form>
  </TeamDialog>;
}

export function Warnings() {
  const {data,error,reload} = useList<{people:Person[]}>("warnings");
  const [query,setQuery] = useState("");
  const [open,setOpen] = useState<{person:Person;index:number}>();
  const [notice,setNotice] = useState("");
  if (!data) return <Loading error={error} reload={reload}/>;
  const people = data.people.filter(p=>normalizeSearch(p.name+" "+p.university).includes(normalizeSearch(query)));
  return <section>
    <div className="platform-row gap-3 mb-4">
      <div><h1 className="font-heading text-2xl text-brand-primary">متابعة المتطوعين</h1>
        <p className="platform-muted mt-1">اختر أول مربع فارغ لتسجيل إنذار، أو مربعًا محددًا لمراجعة السبب.</p>
      </div>
      <label className="team-search"><Search size={17}/><input type="search" placeholder="ابحث بالاسم أو الجامعة" aria-label="ابحث بالاسم أو الجامعة" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    </div>
    {notice && <p role="status" className="team-success">{notice}</p>}
    <div className="review-roster">
      <div className="review-line review-heading"><span>المتطوعون · {people.length}</span><span>الإنذارات</span></div>
      {people.map(person=><div key={person.id} className="review-line">
        <div className="min-w-0"><strong>{person.name}</strong><p className="platform-muted">{person.university}</p></div>
        {person.editable ? <div className="review-slots" role="group" aria-label={"إنذارات "+person.name}>
          {[0,1,2].map(index=>{
            const issued = Boolean(person.warnings[index]);
            const label = (issued ? "عرض" : "تسجيل")+" الإنذار "+["الأول","الثاني","الثالث"][index]+" · "+person.name;
            return <button key={index} type="button" aria-label={label} title={label} disabled={index>person.warnings.length}
              className={issued?"issued":""} onClick={()=>{setNotice("");setOpen({person,index});}}>
              {issued ? <Check size={19} strokeWidth={3}/> : <span>{index+1}</span>}
            </button>;
          })}
        </div> : <span className="platform-muted">غير متاح لحسابك</span>}
      </div>)}
      {!people.length && <p className="platform-empty">لا يوجد متطوع مطابق للبحث.</p>}
    </div>
    {open && <WarningDialog {...open} close={()=>setOpen(undefined)} saved={message=>{setOpen(undefined);setNotice(message);reload();}}/>}
  </section>;
}

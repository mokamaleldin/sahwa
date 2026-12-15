"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ArrowUpLeft, LockKeyhole } from "lucide-react";
import TeamComboField, { type ComboOption } from "../../components/Team/TeamComboField";
import TeamDialog from "../../components/Team/TeamDialog";
import { teamRequest } from "../../lib/team";

const endpoint = "/api/review?view=form";
type Targets = {
  people: {id:string; name:string; university:string; general:boolean}[];
  entities: {id:string; name:string}[];
};

function ComplaintDialog({close, sent}: {close:()=>void; sent:()=>void}) {
  const [targets,setTargets] = useState<Targets>();
  const [selected,setSelected] = useState<ComboOption>();
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    teamRequest<Targets>({signal:controller.signal},endpoint).then(setTargets).catch(e => {
      if (!controller.signal.aborted) setError(e.message);
    });
    return () => controller.abort();
  }, []);
  const groups = targets ? [
    {title:"الجهات",options:targets.entities.map(e => ({id:"entity/"+e.id,title:e.name}))},
    {title:"الأشخاص",options:targets.people.map(p => ({
      id:"person/"+p.id, title:[p.name,p.university].filter(Boolean).join(" · "),
      ...(p.general ? {status:"المسؤول العام"} : {}),
    }))},
  ] : [];
  const aboutGeneral = selected?.id === "entity/leadership" || Boolean(selected?.status);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || busy) return;
    const slash = selected.id.indexOf("/");
    const details = new FormData(event.currentTarget).get("details");
    setBusy(true);
    setError("");
    try {
      await teamRequest({ method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({type:selected.id.slice(0,slash),id:selected.id.slice(slash+1),details}) },endpoint);
      sent();
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّر إرسال الشكوى.");
      setBusy(false);
    }
  }
  return <TeamDialog title="الشكاوى والتظلمات" onClose={close} busy={busy}>
    <form className="team-form-body platform-form" onSubmit={submit}>
      <p className="platform-muted">يظهر اسمك ونص الشكوى لمجلس المتابعة والمراجعة والتظلمات وللمسؤول العام. إذا كانت الشكوى تخص المسؤول العام، اختر اسمه أو «القيادة العامة» من القائمة ليطّلع عليها المجلس وحده.</p>
      {targets ? <TeamComboField label="الشخص أو الجهة المعنية" placeholder="ابحث بالاسم أو الجامعة أو الجهة"
        value={selected?.title || ""} selectedId={selected?.id || ""} allowCustom={false} required
        groups={groups} onChange={() => setSelected(undefined)} onQueryChange={() => setSelected(undefined)} onSelectOption={setSelected} />
        : !error && <p role="status">جارٍ تحميل الأسماء والجهات…</p>}
      {selected && <p role="status" className="platform-muted flex gap-2 items-center">
        <LockKeyhole size={16} className="shrink-0"/>
        {aboutGeneral ? "هذه الشكوى متاحة للمجلس فقط." : "سيظهر اسمك ونص الشكوى للمجلس وللمسؤول العام."}
      </p>}
      <label className="team-field"><span>ما الذي حدث؟ *</span>
        <textarea required maxLength={3000} rows={5} name="details" placeholder="اكتب ما حدث باختصار، وتجنّب ذكر بيانات شخصية غير ضرورية." />
      </label>
      {error && <p role="alert" className="team-error">{error}</p>}
      <div className="team-dialog-footer">
        <button className="team-button" disabled={busy || !selected}>{busy ? "جارٍ الإرسال…" : "إرسال الشكوى"}</button>
        <button type="button" className="team-button team-button-secondary" disabled={busy} onClick={close}>إلغاء</button>
      </div>
    </form>
  </TeamDialog>;
}

export default function ComplaintForm({onSent}: {onSent:()=>void}) {
  const [open,setOpen] = useState(false);
  return <>
    <button type="button" className="platform-card platform-tool-card text-right" onClick={()=>setOpen(true)}>
      <h2 className="font-heading">الشكاوى والتظلمات</h2>
      <p>قدّم شكوى أو تظلّمًا بشأن شخص أو جهة داخل صحوة إلى مجلس المتابعة والمراجعة والتظلمات.</p>
      <span className="team-card-action">فتح النموذج <ArrowUpLeft size={16}/></span>
    </button>
    {open && <ComplaintDialog close={()=>setOpen(false)} sent={()=>{setOpen(false); onSent();}} />}
  </>;
}

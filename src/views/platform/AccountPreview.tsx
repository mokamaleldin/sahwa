"use client";
import { useMemo,useState } from "react";
import { Search,Eye } from "lucide-react";
import PageHeading from "../../components/shared/PageIdentity";
import { normalizeSearch } from "../../../shared/team-options.js";
import { changeAccountPreview } from "../../lib/sessionClient";
type Account = {id:string;fullName:string;university:string;status:string;username:string;roles:string[]};

export default function AccountPreview({accounts}:{accounts:Account[]}){
  const [query,setQuery]=useState("");
  const [university,setUniversity]=useState("");
  const [selected,setSelected]=useState<Account|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const universities=useMemo(()=>[...new Set(accounts.map(p=>p.university).filter(Boolean))].sort(),[accounts]);
  const filtered=useMemo(()=>accounts.filter(p=>(!university||p.university===university)&&normalizeSearch(query).split(/\s+/).every(word=>normalizeSearch([p.fullName,p.username,p.university,...p.roles].join(" ")).includes(word))),[accounts,query,university]);
  async function start(){
    if(!selected||busy)return;
    setBusy(true);setError("");
    try{await changeAccountPreview("preview-start",selected.id);}catch(reason){setError(reason instanceof Error?reason.message:"تعذر فتح المعاينة.");setBusy(false);}
  }
  return <>
    <PageHeading title="معاينة حساب عضو" description="شاهد المنصة ببيانات وصلاحيات الحساب الفعلية دون تغيير كلمة المرور أو تسجيل الدخول باسمه."/>
    <section className="platform-card mb-4">
      <p>هذه المعاينة للقراءة فقط، مدتها 30 دقيقة، وتسجل عملية الدخول والخروج باسم مالك المنصة. لا تظهر بيانات الشكاوى السرية.</p>
      <div className="team-simple-filters mt-4">
        <label className="team-search"><Search size={18}/><input aria-label="البحث عن حساب" placeholder="ابحث بالاسم أو الدور أو اسم المستخدم…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <label className="team-field"><span>الجامعة</span><select value={university} onChange={e=>setUniversity(e.target.value)}><option value="">كل الجامعات</option>{universities.map(u=><option key={u}>{u}</option>)}</select></label>
      </div>
      <p className="platform-muted mt-3" role="status">{filtered.length.toLocaleString("ar-EG")} حسابًا مفعّلًا</p>
      {error&&<p className="team-error" role="alert">{error}</p>}
      <div className="preview-accounts-list">
        {filtered.map(p=><button type="button" className="preview-account-row" key={p.id} aria-pressed={selected?.id===p.id} disabled={busy} onClick={()=>setSelected(p)}>
          <div><strong>{p.fullName}</strong><small>{[p.university,p.username,p.status].filter(Boolean).join(" · ")}</small><small>{p.roles.join(" | ")||"دون تكليف"}</small></div><Eye size={18} aria-hidden="true"/>
        </button>)}
        {!filtered.length&&<p className="platform-muted">لا توجد حسابات مطابقة.</p>}
      </div>
      {selected&&<div className="preview-confirm"><strong>معاينة حساب: {selected.fullName}</strong><button type="button" className="team-button" onClick={()=>void start()} disabled={busy}>{busy?"جارٍ فتح المعاينة…":"دخول في وضع المعاينة"}</button><button type="button" className="team-button team-button-secondary" disabled={busy} onClick={()=>setSelected(null)}>إلغاء</button></div>}
    </section>
  </>;
}

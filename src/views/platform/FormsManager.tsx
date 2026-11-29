"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { FINANCE_FORM_SLUG,FINANCE_CORE_IDS } from "../../../shared/finance-form.js";
import DynamicFormFields from "../../components/Team/DynamicFormFields";
import PageHeading from "../../components/shared/PageIdentity";
import TeamDialog from "../../components/Team/TeamDialog";
import { teamRequest } from "../../lib/team";

type Json = Record<string, unknown>;
const SECTOR: Record<string, string> = { youth: "الشباب", women: "الطالبات" };

interface FieldDef {
  id: string;
  label: string;
  type: string;
  required: boolean;
  options?: string[];
  description?: string;
}
interface FormDef {
  id: string;
  slug: string;
  title: string;
  description: string;
  fields: FieldDef[];
  audience: { sectors: string[]; scope?: string; roles?:string[]; people?:string[] };
  active: boolean;
  confidential: boolean;
  sortOrder: number;
  revision: number;
  routing: Json;
}

type Role={id:string;title:string;scope:string;team:string;category:string;level:string};
type Person={id:string;fullName:string;university:string};
type Target={roleId?:string;personId?:string;university?:string|null;sector?:string|null};
function TargetEditor({targets,roles,people,change}:{targets:Target[];roles:Role[];people:Person[];change:(targets:Target[])=>void}){
 return <div className="platform-list">{targets.map((t,i)=><div key={i} className="platform-item"><label className="team-field"><span>المستقبل</span><select value={t.personId?"p:"+t.personId:"r:"+(t.roleId||"")} onChange={e=>{const [type,id]=e.target.value.split(":");change(targets.map((x,j)=>j===i?{...x,roleId:type==="r"?id:undefined,personId:type==="p"?id:undefined}:x));}}><option value="r:">اختر</option><optgroup label="الأدوار">{roles.map(r=><option key={r.id} value={"r:"+r.id}>{r.title}</option>)}</optgroup><optgroup label="الأشخاص">{people.map(p=><option key={p.id} value={"p:"+p.id}>{p.fullName} — {p.university}</option>)}</optgroup></select></label><div className="team-simple-filters"><label className="team-field"><span>الجامعة</span><select value={t.university||""} onChange={e=>change(targets.map((x,j)=>j===i?{...x,university:e.target.value||null}:x))}><option value="">افتراضي حسب الدور</option><option value="submitter">جامعة مقدم الطلب</option>{[...new Set(people.map(p=>p.university).filter(Boolean))].map(u=><option key={u}>{u}</option>)}</select></label><label className="team-field"><span>القطاع</span><select value={t.sector||""} onChange={e=>change(targets.map((x,j)=>j===i?{...x,sector:e.target.value||null}:x))}><option value="">افتراضي حسب الدور</option><option value="submitter">قطاع مقدم الطلب</option><option value="youth">الشباب</option><option value="women">الطالبات</option></select></label></div><button type="button" className="team-text-button" onClick={()=>change(targets.filter((_,j)=>i!==j))}>إزالة المستقبل</button></div>)}<button type="button" className="team-text-button" onClick={()=>change([...targets,{roleId:""}])}>إضافة مستقبل</button></div>;
}
function FormEditor({
  form,
  routeRoles,
  people,
  onClose,
  onSaved,
}: {
  form: FormDef;
  routeRoles: Role[];
  people: Person[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [draft, setDraft] = useState(form);
  const financial=form.slug===FINANCE_FORM_SLUG;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview,setPreview]=useState(false);
  const [personQuery,setPersonQuery]=useState("");
  const setField = (i: number, patch: Partial<FieldDef>) =>
    setDraft((d) => ({ ...d, fields: d.fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) }));

  async function save() {
    setBusy(true);
    setError("");
    try {
      await teamRequest(
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "save-form",
            id: form.id,
            revision: form.revision,
            form: draft,
          }),
        },
        "/api/forms",
      );
      onSaved(form.id ? "تم حفظ تعديلات النموذج." : "تم إنشاء النموذج الجديد.");
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر الحفظ.");
      setBusy(false);
    }
  }

  return (
    <TeamDialog title={form.id ? `تعديل ${form.title}` : "إنشاء نموذج جديد"} onClose={onClose} busy={busy}>
      <div className="team-form-body platform-form">
        <label className="team-field">
          <span>العنوان *</span>
          <input value={draft.title} disabled={financial} autoFocus onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={120} />
        </label>
        <label className="team-field">
          <span>الوصف</span>
          <textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} maxLength={600} />
        </label>
        {!financial&&<><label className="team-field"><span>طريقة توجيه الردود</span><select value={String(draft.routing.by)} onChange={e=>setDraft(d=>({...d,routing:e.target.value==="recipients"?{by:"recipients",targets:[{roleId:""}]}:e.target.value==="conditional"?{by:"conditional",field:"",cases:{}}:e.target.value==="scope"?{by:"scope",university:"internal-activities-lead",central:"central-activities-lead"}:{by:"fixed",role:"media-lead"}}))}>
          <option value="recipients">مستقبلون محددون</option><option value="conditional">بحسب إجابة</option><option value="fixed">دور واحد</option><option value="scope">جامعي أو مركزي</option>
        </select></label>
        {draft.routing.by==="fixed"&&<label className="team-field"><span>الدور المستقبل</span><select value={String(draft.routing.role)} onChange={e=>setDraft(d=>({...d,routing:{...d.routing,role:e.target.value}}))}>{routeRoles.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></label>}
        {draft.routing.by==="scope"&&<>{(["university","central"] as const).map(k=><label key={k} className="team-field"><span>{k==="university"?"الدور المستقبل جامعيًا":"الدور المستقبل مركزيًا"}</span><select value={String(draft.routing[k])} onChange={e=>setDraft(d=>({...d,routing:{...d.routing,[k]:e.target.value}}))}>{routeRoles.filter(r=>r.scope===k).map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></label>)}</>}
        {draft.routing.by==="recipients"&&<TargetEditor targets={draft.routing.targets as Target[]} roles={routeRoles} people={people} change={targets=>setDraft(d=>({...d,routing:{...d.routing,targets}}))}/>}
        {draft.routing.by==="conditional"&&<><label className="team-field"><span>حقل التوجيه الإجباري</span><select value={String(draft.routing.field)} onChange={e=>setDraft(d=>({...d,routing:{...d.routing,field:e.target.value,cases:{}}}))}><option value="">اختر</option>{draft.fields.filter(f=>f.type==="select"&&f.required).map(f=><option key={f.id} value={f.id}>{f.label}</option>)}</select></label>{draft.fields.find(f=>f.id===draft.routing.field)?.options?.map(o=><div key={o}><strong>{o}</strong><TargetEditor targets={(draft.routing.cases as Record<string,Target[]>)?.[o]||[]} roles={routeRoles} people={people} change={targets=>setDraft(d=>({...d,routing:{...d.routing,cases:{...(d.routing.cases as Record<string,Target[]>),[o]:targets}}}))}/></div>)}</>}
        </>}
        <fieldset className="team-field">
          <legend className="text-[#350E15] font-medium text-[13px] mb-2">الحقول</legend>
          {draft.fields.map((f, i) => (
            <div key={i} className="platform-item mb-2">
              <div className="flex flex-wrap gap-2 items-center">
                <input
                  aria-label="اسم الحقل"
                  disabled={financial&&FINANCE_CORE_IDS.has(f.id)}
                  value={f.label}
                  onChange={(e) => setField(i, { label: e.target.value })}
                  maxLength={120}
                />
                <select
                  aria-label="نوع الحقل"
                  value={f.type}
                  onChange={(e) =>
                    setField(i, {
                      type: e.target.value,
                      options: ["select","multi_select"].includes(e.target.value) ? f.options || [] : undefined,
                    })
                  }
                  disabled={f.id === "scope" || financial&&FINANCE_CORE_IDS.has(f.id)}
                >
                  <option value="short_text">نص قصير</option>
                  <option value="long_text">نص طويل</option>
                  <option value="select">اختيار واحد</option><option value="multi_select">اختيارات متعددة</option><option value="number">رقم</option><option value="date">تاريخ</option><option value="file">ملف أو صورة</option>
                  <option value="url">رابط</option>
                </select>
                <label className="platform-check">
                  <input
                    type="checkbox"
                    checked={f.required}
                    onChange={(e) => setField(i, { required: e.target.checked })}
                    disabled={f.id === "scope" || financial&&FINANCE_CORE_IDS.has(f.id)}
                  />
                  مطلوب
                </label>
                {f.id !== "scope" && !(financial&&FINANCE_CORE_IDS.has(f.id)) && (
                  <button
                    type="button"
                    className="team-text-button team-delete-action"
                    onClick={() => setDraft((d) => ({ ...d, fields: d.fields.filter((_, j) => j !== i) }))}
                  >
                    حذف
                  </button>
                )}
              </div>
              <input aria-label="وصف الحقل" placeholder="وصف توضيحي اختياري" value={f.description||""} onChange={e=>setField(i,{description:e.target.value})}/>
              <div className="flex gap-2"><button type="button" disabled={i===0} className="team-text-button" onClick={()=>setDraft(d=>{const fields=[...d.fields];[fields[i-1],fields[i]]=[fields[i],fields[i-1]];return {...d,fields};})}>لأعلى</button><button type="button" disabled={i===draft.fields.length-1} className="team-text-button" onClick={()=>setDraft(d=>{const fields=[...d.fields];[fields[i+1],fields[i]]=[fields[i],fields[i+1]];return {...d,fields};})}>لأسفل</button></div>
              {["select","multi_select"].includes(f.type) && (
                <input
                  className="mt-2"
                  aria-label="الخيارات"
                  value={(f.options || []).join("، ")}
                  onChange={(e) =>
                    setField(i, {
                      options: e.target.value
                        .split(/[،,]/)
                        .map((o) => o.trim())
                        .filter(Boolean),
                    })
                  }
                  disabled={f.id === "scope" || financial&&FINANCE_CORE_IDS.has(f.id)}
                  placeholder="خيار 1، خيار 2"
                />
              )}
            </div>
          ))}
          {draft.fields.length < 20 && (
            <button
              type="button"
              className="team-text-button"
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  fields: [
                    ...d.fields,
                    { id: `f${Date.now().toString(36)}`, label: "حقل جديد", type: "short_text", required: false },
                  ],
                }))
              }
            >
              <Plus size={14} aria-hidden="true" />
              إضافة حقل
            </button>
          )}
        </fieldset>
        {!financial&&<><fieldset className="team-field">
          <legend className="text-[#350E15] font-medium text-[13px] mb-1">من يستطيع استخدامه</legend>
          <div className="flex flex-wrap gap-4">
            {(["youth", "women"] as const).map((s) => (
              <label key={s} className="platform-check">
                <input
                  type="checkbox"
                  checked={draft.audience.sectors.includes(s)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      audience: {
                        ...draft.audience,
                        sectors: e.target.checked
                          ? [...draft.audience.sectors, s]
                          : draft.audience.sectors.filter((x) => x !== s),
                      },
                    })
                  }
                />
                {SECTOR[s]}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="team-field"><span>نطاق العمل</span><select value={draft.audience.scope||"all"} onChange={e=>setDraft(d=>({...d,audience:{...d.audience,scope:e.target.value}}))}><option value="all">الجميع</option><option value="university">الفرق الجامعية</option><option value="central">الفرق المركزية</option></select></label>
        <fieldset className="team-field"><legend>الأدوار (عدم الاختيار يعني جميع الأدوار)</legend><div className="flex flex-wrap gap-2">{[{title:"المتطوعون",ids:routeRoles.filter(r=>r.level==="volunteer").map(r=>r.id)},{title:"مسؤولو الجامعات",ids:routeRoles.filter(r=>r.category==="universities").map(r=>r.id)},{title:"مسؤولو الوحدات المركزية",ids:routeRoles.filter(r=>r.scope==="central"&&r.level==="lead").map(r=>r.id)},{title:"مجلس الإدارة",ids:["sahwa-lead","women-sector-lead","central-activities-lead","media-lead","central-relations-lead"]},...["activities","media","relations"].map((category,i)=>({title:["الأنشطة","الإعلام","العلاقات العامة"][i],ids:routeRoles.filter(r=>r.category===category).map(r=>r.id)}))].map(g=><button type="button" className="team-text-button" key={g.title} onClick={()=>setDraft(d=>({...d,audience:{...d.audience,roles:[...new Set([...(d.audience.roles||[]),...g.ids])]}}))}>{g.title}</button>)}</div><select multiple size={5} value={draft.audience.roles||[]} onChange={e=>setDraft(d=>({...d,audience:{...d.audience,roles:Array.from(e.target.selectedOptions,o=>o.value)}}))}>{routeRoles.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select><button type="button" className="team-text-button" onClick={()=>setDraft(d=>({...d,audience:{...d.audience,roles:[]}}))}>إلغاء تحديد الأدوار</button></fieldset>
        <label className="team-field"><span>أشخاص محددون (بالإضافة إلى الأدوار المختارة)</span><input value={personQuery} onChange={e=>setPersonQuery(e.target.value)} placeholder="بحث بالاسم"/></label>
        <div style={{maxHeight:180,overflow:"auto"}}>{people.filter(p=>p.fullName.includes(personQuery)||(draft.audience.people||[]).includes(p.id)).map(p=><label className="platform-check" key={p.id}><input type="checkbox" checked={(draft.audience.people||[]).includes(p.id)} onChange={e=>setDraft(d=>({...d,audience:{...d.audience,people:e.target.checked?[...(d.audience.people||[]),p.id]:(d.audience.people||[]).filter(id=>id!==p.id)}}))}/>{p.fullName} — {p.university}</label>)}</div>
        </>}
        {financial&&<p className="platform-muted">الحقول الأساسية والربط المالي محميان. صلاحية تقديم هذا النموذج يحددها مسؤول المالية.</p>}
        <button className="team-text-button" type="button" onClick={()=>setPreview(p=>!p)}>{preview?"إغلاق المعاينة":"معاينة النموذج"}</button>
        {preview&&<section className="platform-card"><h3>{draft.title}</h3><p>{draft.description}</p><DynamicFormFields fields={draft.fields} disabled/></section>}
        <label className="platform-check">
          <input
            type="checkbox"
            checked={draft.active}
            disabled={form.confidential}
            onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
          />
          مفعل
        </label>
        {form.confidential && (
          <p className="platform-notice">
            لا يُفعّل نموذج الشكاوى قبل اعتماد جهة استقبال مستقلة ومسار وصول آمن.
          </p>
        )}
        {error && (
          <p className="team-error" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="team-dialog-footer">
        <button type="button" className="team-button" onClick={() => void save()} disabled={busy}>
          {busy && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
          حفظ
        </button>
        <button type="button" className="team-button team-button-secondary" onClick={onClose} disabled={busy}>
          إلغاء
        </button>
      </div>
    </TeamDialog>
  );
}

export default function FormsManager() {
  const [data, setData] = useState<{ forms: FormDef[]; routeRoles: Role[]; people:Person[] } | null>(null);
  const [editing, setEditing] = useState<FormDef | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await teamRequest({}, "/api/forms?view=manage"));
      setError("");
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر التحميل.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function deleteForm(form: FormDef) {
    setDeletingId(form.id);
    setError("");
    setNotice("");
    try {
      await teamRequest(
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target: "form", id: form.id, revision: form.revision }),
        },
        "/api/forms",
      );
      setConfirmingId(null);
      setNotice(`تم حذف نموذج «${form.title}».`);
      await load();
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر حذف النموذج.");
    } finally {
      setDeletingId(null);
    }
  }

  const routeLabel = (r: Json) => {
    if (!data) return "";
    if(r.by==="recipients"||r.by==="conditional")return r.by==="recipients"?"مستقبلون محددون":"حسب الإجابة";
    return r.by === "fixed"
      ? data.routeRoles.find((x) => x.id === r.role)?.title || String(r.role)
      : `جامعي: ${data.routeRoles.find((x) => x.id === r.university)?.title} / مركزي: ${data.routeRoles.find((x) => x.id === r.central)?.title}`;
  };

  return (
    <>
      <PageHeading
        title="إدارة النماذج"
        description="إنشاء وتعديل وحذف نماذج الاقتراحات والطلبات، وتحديد الجهة المستقبلة لكل نموذج."
      />
      <div className="team-directory-toolbar">
        <p className="platform-muted m-0">
          الطلبات السابقة تحتفظ بنسخة من حقول النموذج وقت إرسالها.
        </p>
        <button
          type="button"
          className="team-button"
          disabled={!data}
          onClick={() => {
            setNotice("");
            setEditing({
              id: "",
              slug: "",
              title: "",
              description: "",
              fields: [{ id: "title", label: "العنوان", type: "short_text", required: true }],
              audience: { sectors: ["youth", "women"] },
              active: false,
              confidential: false,
              sortOrder: 100,
              revision: 1,
              routing: { by: "recipients", targets: [{roleId:""}] },
            });
          }}
        >
          <Plus size={17} aria-hidden="true" />
          إنشاء نموذج
        </button>
      </div>

      {notice && (
        <p className="team-success" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="team-error mb-4" role="alert">
          {error}
        </p>
      )}

      {!data ? (
        !error && (
          <p className="team-loading">
            <Loader2 className="animate-spin" aria-hidden="true" /> جارٍ التحميل…
          </p>
        )
      ) : (
        <div className="platform-list">
          {data.forms.map((f) => {
            const protectedForm = f.confidential || [FINANCE_FORM_SLUG,"relations-bank"].includes(f.slug);
            const confirming = confirmingId === f.id;
            const deleting = deletingId === f.id;
            return (
              <article key={f.id} className="platform-item">
                <div className="platform-row">
                  <h2 className="font-heading text-base text-brand-primary m-0">{f.title}</h2>
                  <div className="platform-chips">
                    <span className="platform-chip">
                      {f.active ? "مفعل" : "معطل"}
                      {f.confidential ? " — سري" : ""}
                    </span>
                  </div>
                </div>
                {f.description && <p className="mt-1">{f.description}</p>}
                <p className="mt-2">
                  الحقول: {f.fields.map((x) => x.label).join("، ")} · الجهة المستقبلة:{" "}
                  {f.slug===FINANCE_FORM_SLUG?"مسؤول المالية":routeLabel(f.routing)}
                </p>

                {confirming && (
                  <div className="team-delete-confirm" role="alert">
                    <p>هل تريد حذف نموذج «{f.title}»؟</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="team-button team-button-secondary"
                        autoFocus
                        onClick={() => setConfirmingId(null)}
                        disabled={deleting}
                      >
                        تراجع
                      </button>
                      <button
                        type="button"
                        className="team-button team-button-danger"
                        onClick={() => void deleteForm(f)}
                        disabled={deleting}
                      >
                        {deleting && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
                        تأكيد الحذف
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" className="team-text-button" onClick={() => setEditing(f)} disabled={deleting}>
                    <Pencil size={14} aria-hidden="true" />
                    تعديل
                  </button>
                  {!protectedForm && (
                    <button
                      type="button"
                      className="team-text-button team-delete-action"
                      onClick={() => setConfirmingId(f.id)}
                      disabled={deleting || confirming}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      حذف النموذج
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editing && data && (
        <FormEditor
          routeRoles={data.routeRoles}
          people={data.people}
          form={editing}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null);
            setNotice(msg);
            void load();
          }}
        />
      )}
    </>
  );
}

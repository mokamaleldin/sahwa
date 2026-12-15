"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowUpLeft, Inbox, Loader2, Settings2 } from "lucide-react";
import { Helmet } from "react-helmet-async";
import Link from "next/link";
import PageHeading from "../components/shared/PageIdentity";
import ComplaintForm from "./platform/ComplaintForm";
import TeamDialog from "../components/Team/TeamDialog";
import DynamicFormFields,{readDynamicFields,type DynamicField} from "../components/Team/DynamicFormFields";
import { teamRequest } from "../lib/team";
import { useSession } from "../auth/useSession";

interface FormDef {
  id: string;
  slug: string;
  title: string;
  description: string;
  fields: DynamicField[];
}
interface Submission {
  id: string;
  title: string;
  status: string;
  statusLabel: string;
  response: string;
  respondedBy: string;
  routeTitle: string;
  createdAt: string;
}
interface Data {
  forms: FormDef[];
  pending: { id: string; title: string; description: string; confidential: boolean }[];
  submissions: Submission[];
  finance?:{available:boolean;description:string;count:number}|null;
}

export function FormDialog({
  form,
  readOnly = false,
  onClose,
  onSent,
}: {
  form: FormDef;
  readOnly?: boolean;
  onClose: () => void;
  onSent: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly) return;
    const data = new FormData(event.currentTarget);

    setBusy(true);
    setError("");
    try {
      const answers=await readDynamicFields(form.fields,data);
      const result = await teamRequest<{ routeTitle: string }>(
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ formId: form.id, answers }),
        },
        "/api/forms",
      );
      onSent(`وصل طلبك إلى: ${result.routeTitle}. يمكنك متابعته من «طلباتي».`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر الإرسال.");
      setBusy(false);
    }
  }

  return (
    <TeamDialog title={form.title} onClose={onClose} busy={busy}>
      <form className="team-form-body platform-form" onSubmit={submit}>
        {form.description && <p className="platform-muted">{form.description}</p>}
        {readOnly ? (
          <p className="platform-notice">
            أنت تتصفح النموذج بحساب المسؤول العام (معاينة). يمكن لأصحاب حسابات المتطوعين تقديم الطلبات منه، ويمكنك تعديله من إدارة النماذج.
          </p>
        ) : (
          <p className="platform-muted">يُعرف اسمك وجامعتك تلقائيًا من حسابك.</p>
        )}

        <DynamicFormFields fields={form.fields} disabled={readOnly}/>

        {error && (
          <p className="team-error" role="alert">
            {error}
          </p>
        )}
        <div className="team-dialog-footer">
          <button type="button" className="team-button team-button-secondary" onClick={onClose} disabled={busy}>
            {readOnly ? "إغلاق" : "إلغاء"}
          </button>
          {!readOnly && (
            <button type="submit" className="team-button" disabled={busy}>
              {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              إرسال
            </button>
          )}
        </div>
      </form>
    </TeamDialog>
  );
}

export default function TeamForms() {
  const { user } = useSession();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<FormDef | null>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await teamRequest<Data>({}, "/api/forms"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر تحميل النماذج.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function hideRequest(id:string) {
    if (!confirm("حذف الطلب من قائمة طلباتي؟ يبقى لدى الجهة المختصة إذا سبق إرساله.")) return;
    try { await teamRequest({method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})},"/api/forms"); setData(d=>d ? {...d,submissions:d.submissions.filter(s=>s.id!==id)} : d); }
    catch(reason) { setError(reason instanceof Error ? reason.message : "تعذر حذف الطلب."); }
  }
  const isOwner = user?.kind === "owner";

  return (
    <>
      <Helmet>
        <title>النماذج | صحوة</title>
      </Helmet>
      <PageHeading
        title="النماذج"
        description="شارك أفكارك ومبادراتك واقتراحاتك — تصل تلقائيًا إلى الجهة المختصة."
      />

      {(user?.nav?.inbox || user?.nav?.manageForms) && (
        <div className="platform-row mb-5">
          <span />
          <div className="flex flex-wrap gap-2">
            {user?.nav?.inbox && (
              <Link className="team-button team-button-secondary" href="/team/forms/inbox">
                <Inbox size={16} aria-hidden="true" />
                الطلبات الواردة
              </Link>
            )}
            {user?.nav?.manageForms && (
              <Link className="team-button" href="/team/forms/manage">
                <Settings2 size={16} aria-hidden="true" />
                إدارة وإضافة النماذج
              </Link>
            )}
          </div>
        </div>
      )}

      {notice && (
        <p className="team-success" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="team-error" role="alert">
          {error}
        </p>
      )}

      {!data && !error ? (
        <p className="team-loading">
          <Loader2 className="animate-spin" aria-hidden="true" /> جارٍ التحميل…
        </p>
      ) : (
        data && (
          <>
            <div className="platform-grid platform-grid-3">
              {data.finance?.available&&<Link className="platform-card platform-tool-card text-right" href="/team/forms/finance"><h2 className="font-heading">طلب مالي</h2><p>{data.finance.description}</p><span className="team-card-action">فتح النموذج <ArrowUpLeft size={16}/></span></Link>}
              {user?.kind === "account" && !user.preview && (
                <ComplaintForm onSent={() => setNotice("وصلت شكواك إلى مجلس المتابعة والمراجعة والتظلمات. حفاظًا على الخصوصية، لن تظهر في قائمة طلباتي.")} />
              )}
              {data.forms.map((form) => (
                <button
                  key={form.id}
                  type="button"
                  className="platform-card platform-tool-card text-right hover:border-[#D6AD63]"
                  onClick={() => {
                    setNotice("");
                    setOpen(form);
                  }}
                >
                  <h2 className="font-heading">{form.title}</h2>
                  <p>{form.description}</p>
                  <span className="team-card-action">
                    فتح النموذج
                    <ArrowUpLeft size={16} aria-hidden="true" />
                  </span>
                </button>
              ))}

            </div>

            {(!isOwner||Boolean(data.finance?.count)) && (
              <>
                <h2 className="platform-section-title font-heading">طلباتي</h2>
                {Boolean(data.finance?.count)&&<Link href="/team/forms/finance" className="team-button team-button-secondary mb-3">طلباتي المالية ({data.finance?.count})</Link>}
                {data.submissions.length ? (
                  <div className="platform-list">
                    {data.submissions.map((s) => (
                      <article key={s.id} className="platform-item">
                        <div className="platform-row">
                          <h4>{s.title}</h4>
                          <div className="flex items-center gap-2"><span className="platform-chip">{s.statusLabel}</span><button type="button" className="team-text-button" onClick={()=>void hideRequest(s.id)}>حذف</button></div>
                        </div>
                        <p>
                          {new Date(s.createdAt).toLocaleDateString("ar-EG")} · إلى: {s.routeTitle}
                        </p>
                        {s.response && (
                          <p className="mt-1">
                            الرد: {s.response}
                            {s.respondedBy && ` — ${s.respondedBy}`}
                          </p>
                        )}
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="platform-empty">لم تقدّم طلبات بعد.</p>
                )}
              </>
            )}
          </>
        )
      )}

      {open && (
        <FormDialog
          form={open}
          readOnly={isOwner}
          onClose={() => setOpen(null)}
          onSent={(m) => {
            setOpen(null);
            setNotice(m);
            void load();
          }}
        />
      )}
    </>
  );
}

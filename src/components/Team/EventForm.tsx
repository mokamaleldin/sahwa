import { useState, type FormEvent } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { TEAM_TITLES } from "../../../shared/platform-roles.js";
import TeamDialog from "./TeamDialog";
import TeamComboField from "./TeamComboField";
import { rankPersonOptions } from "../../../shared/person-search.js";
import type {
  SahwaEvent,
  SahwaEventInput,
  ResponsibleVolunteer,
  EventExtra,
  EventScope,
} from "../../lib/team";

const SECTOR: Record<string, string> = { youth: "الشباب", women: "الطالبات" };
export const scopeLabel = (s: EventScope) =>
  [s.university === "*central*" ? "مركزي" : s.university || "كل الجامعات", s.sector ? SECTOR[s.sector] : "كل القطاعات", s.team ? TEAM_TITLES[s.team as keyof typeof TEAM_TITLES] : ""].filter(Boolean).join(" — ");

export default function EventForm({
  event,
  volunteers,
  onSave,
  onDelete,
  onClose,
  scopes = [],
}: {
  event: SahwaEvent | null;
  volunteers: ResponsibleVolunteer[];
  onSave: (input: SahwaEventInput, extra?: EventExtra) => Promise<void>;
  onDelete: () => Promise<void>;
  onClose: () => void;
  scopes?: EventScope[];
}) {
  const [scopeIndex, setScopeIndex] = useState(0);
  const [progress, setProgress] = useState(event?.progress || "");
  const [shared, setShared] = useState(event?.audience === "internal");
  const [input, setInput] = useState<SahwaEventInput>(
    event
      ? { ...event }
      : {
          title: "",
          eventDate: "",
          responsibleId: null,
          attendance: null,
          notes: "",
        },
  );
  const [responsible, setResponsible] = useState(
    event?.responsibleId || (event?.responsible ? "__legacy__" : ""),
  );
  // Keep the selected record ID separate from the search text so duplicate
  // names cannot silently resolve to a different person.
  const options = volunteers.map(p=>({id:p.id,title:p.fullName,status:[p.university,p.status && p.status!=="نشط" ? p.status : ""].filter(Boolean).join(" — "),keywords:p.university}));
  if(event?.responsible && event.responsibleId && !options.some(p=>p.id===event.responsibleId)){
    options.push({id:event.responsibleId,title:event.responsible,status:"مسجل سابقًا",keywords:""});
  }
  if(event?.responsible && !event.responsibleId){
    options.push({id:"__legacy__",title:event.responsible,status:"مسجل سابقًا",keywords:""});
  }
  options.sort((a,b)=>a.title.localeCompare(b.title,"ar"));
  options.unshift({id:"",title:"بدون مسؤول محدد",status:"",keywords:""});
  const selectedName = options.find(p=>p.id===responsible)?.title || "";
  const [responsibleText,setResponsibleText]=useState(responsible ? selectedName : "");
  const [searchPending,setSearchPending]=useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [confirm, setConfirm] = useState(false);
  async function act(remove = false) {
    if (busy) return;
    if (!remove && searchPending) { setError("اختر المسؤول من نتائج البحث أو اختر بدون مسؤول محدد."); return; }
    setBusy(true);
    setError("");
    try {
      if (remove) await onDelete();
      else
        await onSave({
          ...input,
          responsibleId:
            responsible === "__legacy__" ? null : responsible || null,
          preserveLegacyResponsible: responsible === "__legacy__",
        }, { progress: progress || null, audience: shared ? "internal" : "private", ...(!event && scopes[scopeIndex] ? { scope: scopes[scopeIndex] } : {}) });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر حفظ التعديل.");
      setBusy(false);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    void act();
  }
  return (
    <TeamDialog
      title={event ? "تعديل الفعالية" : "إضافة فعالية"}
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={submit} aria-busy={busy}>
        <fieldset className="team-form-body" disabled={busy}>
          <div className="team-form-grid">
            {!event && scopes.length > 1 && (
              <label className="team-field team-field-full">
                <span>نطاق الفعالية</span>
                <select value={scopeIndex} onChange={(e) => setScopeIndex(Number(e.target.value))}>
                  {scopes.map((s, i) => <option key={i} value={i}>{scopeLabel(s)}</option>)}
                </select>
              </label>
            )}
            <label className="team-field team-field-full">
              <span>اسم الفعالية *</span>
              <input
                autoFocus
                required
                maxLength={160}
                value={input.title}
                onChange={(e) =>
                  setInput((p) => ({ ...p, title: e.target.value }))
                }
                placeholder="مثال: لقاء صحوة الأسبوعي"
              />
            </label>
            <label className="team-field">
              <span>
                تاريخ الفعالية <small>اختياري</small>
              </span>
              <input
                type="date"
                value={input.eventDate}
                onChange={(e) =>
                  setInput((p) => ({ ...p, eventDate: e.target.value }))
                }
              />
            </label>
            <TeamComboField
              label="المسؤول عنها"
              optional
              allowCustom={false}
              value={responsibleText}
              selectedId={responsible}
              groups={[{options}]}
              placeholder="ابحث باسم المسؤول…"
              maxLength={160}
              rankOptions={rankPersonOptions}
              onChange={value=>{setResponsibleText(value);setSearchPending(true);}}
              onSelectOption={option=>{setResponsible(option.id);setResponsibleText(option.id?option.title:"");setSearchPending(false);setError("");}}
              hint="اختر الاسم من النتائج، بما في ذلك المتطوعون السابقون."
            />
            <label className="team-field">
              <span>
                عدد الحضور <small>اختياري</small>
              </span>
              <input
                type="number"
                min={0}
                max={1000000}
                step={1}
                value={input.attendance ?? ""}
                onChange={(e) =>
                  setInput((p) => ({
                    ...p,
                    attendance:
                      e.target.value === "" ? null : Number(e.target.value),
                  }))
                }
                placeholder="يمكن تركه فارغًا"
              />
            </label>
            <label className="team-field team-field-full">
              <span>
                ملاحظات <small>اختياري</small>
              </span>
              <textarea
                rows={3}
                maxLength={1000}
                value={input.notes}
                onChange={(e) =>
                  setInput((p) => ({ ...p, notes: e.target.value }))
                }
                placeholder="سطر أو اثنان عن الفعالية، إذا احتجت."
              />
            </label>
            <label className="team-field"><span>حالة الفعالية</span>
              <select value={progress} onChange={(e) => setProgress(e.target.value)}><option value="">غير محددة</option><option value="planned">مخططة</option><option value="completed">مكتملة</option><option value="cancelled">ملغاة</option></select>
            </label>
            {(event ? event.canPublish : scopes[scopeIndex]?.canPublish) && <label className="platform-check team-field-full">
              <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
              مشاركة الفعالية مع أهل صحوة داخليًا (الاسم والتاريخ والمسؤول فقط؛ لا الحضور ولا الملاحظات)
            </label>}
          </div>
          {error && (
            <p className="team-error mt-5" role="alert">
              {error}
            </p>
          )}
          {confirm && (
            <div className="team-delete-confirm" role="alert">
              <p>حذف «{event?.title}» من السجل؟</p>
              <div className="flex gap-2 mt-3">
                <button
                  type="button"
                  className="team-button team-button-danger"
                  disabled={busy}
                  onClick={() => void act(true)}
                >
                  تأكيد الحذف
                </button>
                <button
                  type="button"
                  className="team-button team-button-secondary"
                  disabled={busy}
                  onClick={() => setConfirm(false)}
                >
                  تراجع
                </button>
              </div>
            </div>
          )}
        </fieldset>
        <div className="team-dialog-footer">
          <button className="team-button" disabled={busy || confirm}>
            {busy && (
              <Loader2 className="animate-spin" size={17} aria-hidden="true" />
            )}
            {busy ? "جارٍ الحفظ…" : "حفظ الفعالية"}
          </button>
          <button
            type="button"
            className="team-button team-button-secondary"
            disabled={busy}
            onClick={onClose}
          >
            إلغاء
          </button>
          {event && event.canDelete !== false && (
            <button
              type="button"
              className="team-text-button team-delete-action"
              onClick={() => setConfirm(true)}
              disabled={busy || confirm}
            >
              <Trash2 size={16} aria-hidden="true" />
              حذف الفعالية
            </button>
          )}
        </div>
      </form>
    </TeamDialog>
  );
}

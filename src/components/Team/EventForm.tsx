import { useState, type FormEvent } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { TEAM_TITLES } from "../../../shared/platform-roles.js";
import TeamDialog from "./TeamDialog";
import TeamComboField from "./TeamComboField";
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
  const [confirmed,setConfirmed]=useState(Boolean(event?.contributionTeam?.length));
  const [teamIds,setTeamIds]=useState<string[]>(event?.contributionTeam?.filter(p=>p.role!=="lead").map(p=>p.id)||[]);
  const canApprove=event?event.canApproveContributions:scopes[scopeIndex]?.canApproveContributions;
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
  const responsibleOptions = [
    { id: "", title: "بدون مسؤول محدد" },
    ...(event?.responsible && !event.responsibleId ? [{ id: "__legacy__", title: event.responsible, status: "مسجل سابقًا" }] : []),
    ...(event?.responsibleId && !volunteers.some(p => p.id === event.responsibleId) ? [{ id: event.responsibleId, title: event.responsible || "المسؤول المسجل سابقًا", status: "مسجل سابقًا" }] : []),
    ...volunteers.map(person => ({ id: person.id, title: person.fullName, status: [person.university, person.status !== "نشط" ? person.status : ""].filter(Boolean).join(" — ") })),
  ];
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [confirm, setConfirm] = useState(false);
  async function act(remove = false) {
    if (busy) return;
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
        }, { ...(canApprove&&(confirmed||event?.contributionTeam?.length)?{contributionIds:confirmed?[...new Set([...teamIds,...(responsible&&responsible!=="__legacy__"?[responsible]:[])])]:[]}:{}), ...(!event && scopes[scopeIndex] ? { scope: scopes[scopeIndex] } : {}) });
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
              value={responsibleOptions.find(p => p.id === responsible)?.title || ""}
              selectedId={responsible}
              onChange={() => {}}
              onSelectOption={option => setResponsible(option.id)}
              groups={[{ options: responsibleOptions }]}
              placeholder="ابحث باسم المتطوع"
              allowCustom={false}
              hint="تُحتسب قيادة الفعالية تلقائيًا عند حلول تاريخها ما لم تكن مخططة أو ملغاة."
              listLabel="المسؤولون عن الفعاليات"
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
            {canApprove&&<div className="team-field-full">
              <label className="platform-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> توثيق فريق التنفيذ بعد انتهاء الفعالية</label>
              {confirmed&&<div className="mt-3">
                <p className="platform-muted mb-2">قيادة المسؤول تُحتسب تلقائيًا. أضف هنا باقي أعضاء فريق التنفيذ، دون احتساب الحضور العادي.</p>
                <TeamComboField label="أضف عضوًا من فريق التنفيذ" value="" onChange={()=>{}} selectedId="" onSelectOption={p=>setTeamIds(ids=>[...new Set([...ids,p.id])])} groups={[{options:responsibleOptions.filter(p=>p.id&&p.id!=="__legacy__"&&!teamIds.includes(p.id)&&p.id!==responsible)}]} allowCustom={false} placeholder="ابحث باسم العضو" listLabel="فريق التنفيذ"/>
                <div className="platform-chips mt-2">{teamIds.filter(id=>id!==responsible).map(id=><button key={id} type="button" className="platform-chip" onClick={()=>setTeamIds(ids=>ids.filter(x=>x!==id))}>{responsibleOptions.find(p=>p.id===id)?.title||event?.contributionTeam?.find(p=>p.id===id)?.name||"عضو سابق"} ×</button>)}{responsible&&responsible!=="__legacy__"&&<span className="platform-chip platform-chip-gold">{responsibleOptions.find(p=>p.id===responsible)?.title} — قائد الفعالية</span>}</div>
              </div>}
            </div>}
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

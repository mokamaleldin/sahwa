"use client";

import { useState, type FormEvent } from "react";
import { Calendar, Clock, Loader2, Pencil, Plus } from "lucide-react";
import { displayDate, teamRequest } from "../../lib/team";
import { PLATFORM_ROLES } from "../../../shared/platform-roles.js";
import { UNIVERSITIES } from "../../../shared/team-options.js";

export interface HistoryItem {
  id: string;
  roleId: string;
  title: string;
  scope: string;
  teamTitle?: string;
  university?: string | null;
  status: string;
  startsOn?: string;
  endsOn?: string;
  notes?: string;
  endReason?: string;
  assignedBy?: string;
  endedBy?: string;
}

export default function OrganizationalTimeline({
  volunteerId,
  joinedOn,
  items,
  editable = false,
  onChanged,
}: {
  volunteerId?: string;
  joinedOn?: string;
  items: HistoryItem[];
  editable?: boolean;
  onChanged?: () => Promise<void> | void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [notes, setNotes] = useState("");
  const [addingPast, setAddingPast] = useState(false);
  const [pastRoleId, setPastRoleId] = useState("");
  const [pastUniversity, setPastUniversity] = useState("");
  const [editingJoined, setEditingJoined] = useState(false);
  const [joinedInput, setJoinedInput] = useState(joinedOn || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const active = items.filter((i) => i.status === "active");
  const past = items.filter((i) => i.status !== "active");

  async function saveHistoryEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    setBusy(true);
    setError("");
    try {
      await teamRequest(
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "update-assignment-history", assignmentId: editingId, startsOn, endsOn, notes }),
        },
        "/api/admin",
      );
      setEditingId(null);
      await onChanged?.();
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر الحفظ.");
    } finally {
      setBusy(false);
    }
  }

  async function addPastRole(e: FormEvent) {
    e.preventDefault();
    if (!volunteerId || !pastRoleId) return;
    setBusy(true);
    setError("");
    try {
      await teamRequest(
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "add-historical-role",
            volunteerId,
            roleId: pastRoleId,
            university: pastUniversity || null,
            startsOn,
            endsOn,
            notes,
          }),
        },
        "/api/admin",
      );
      setAddingPast(false);
      setPastRoleId("");
      setStartsOn("");
      setEndsOn("");
      setNotes("");
      await onChanged?.();
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر إضافة الدور السابق.");
    } finally {
      setBusy(false);
    }
  }

  async function saveJoinedOn(e: FormEvent) {
    e.preventDefault();
    if (!volunteerId) return;
    setBusy(true);
    setError("");
    try {
      await teamRequest(
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "set-joined-on", volunteerId, joinedOn: joinedInput }),
        },
        "/api/admin",
      );
      setEditingJoined(false);
      await onChanged?.();
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر حفظ تاريخ الانضمام.");
    } finally {
      setBusy(false);
    }
  }

  function renderEntry(item: HistoryItem, isCurrent: boolean) {
    const startLabel = item.startsOn ? displayDate(item.startsOn) : "تاريخ البداية غير مسجل";
    const endLabel = isCurrent ? "حتى الآن" : item.endsOn ? displayDate(item.endsOn) : "تاريخ النهاية غير مسجل";
    const editing = editingId === item.id;

    return (
      <li key={item.id} className="relative pr-6 pb-5 last:pb-0">
        <span
          className={`absolute right-0 top-1.5 w-3 h-3 rounded-full border-2 ${
            isCurrent ? "bg-[#752026] border-[#752026]" : "bg-[#F2E9E2] border-[#D6AD63]"
          }`}
          aria-hidden="true"
        />
        <div className="p-3.5 rounded-xl border border-[var(--line)] bg-[#fff8]">
          <div className="platform-row">
            <div>
              <strong className="text-sm text-[#350E15]">{item.title}</strong>
              <span className="block text-xs text-[var(--text-muted)] mt-0.5">
                {item.scope}
                {item.teamTitle ? ` · ${item.teamTitle}` : ""}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className={`platform-chip ${isCurrent ? "" : "platform-chip-muted"}`}>
                {isCurrent ? "الدور الحالي" : "دور سابق"}
              </span>
              {editable && (
                <button
                  type="button"
                  className="team-text-button"
                  onClick={() => {
                    setEditingId(editing ? null : item.id);
                    setStartsOn(item.startsOn || "");
                    setEndsOn(item.endsOn || "");
                    setNotes(item.notes || "");
                  }}
                >
                  <Pencil size={13} aria-hidden="true" />
                  تعديل التواريخ
                </button>
              )}
            </div>
          </div>

          <p className="text-xs text-[var(--text-muted)] mt-2 mb-0 flex items-center gap-1.5">
            <Clock size={13} aria-hidden="true" />
            <span>
              {startLabel} — {endLabel}
            </span>
          </p>

          {item.notes && <p className="text-xs text-[#350E15]/85 mt-2 mb-0 whitespace-pre-line">{item.notes}</p>}

          {editing && (
            <form className="mt-3 pt-3 border-t border-[var(--line)] space-y-3" onSubmit={saveHistoryEdit}>
              <div className="team-form-grid">
                <label className="team-field">
                  <span>تاريخ البداية</span>
                  <input type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
                </label>
                {!isCurrent && (
                  <label className="team-field">
                    <span>تاريخ النهاية</span>
                    <input type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
                  </label>
                )}
              </div>
              <label className="team-field">
                <span>ملاحظات إدارية اختيارية</span>
                <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="سبب الانتقال أو تفاصيل الفترة…" />
              </label>
              <div className="flex gap-2">
                <button type="submit" className="team-button" disabled={busy}>
                  {busy && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                  حفظ
                </button>
                <button type="button" className="team-button team-button-secondary" onClick={() => setEditingId(null)}>
                  إلغاء
                </button>
              </div>
            </form>
          )}
        </div>
      </li>
    );
  }

  return (
    <section className="space-y-4" dir="rtl" aria-label="المسيرة التنظيمية في صحوة">
      <div className="platform-row">
        <div>
          <h4 className="font-heading text-base text-brand-primary m-0">المسيرة التنظيمية في صحوة</h4>
          <p className="text-xs text-[var(--text-muted)] mt-1 mb-0 flex items-center gap-1.5">
            <Calendar size={13} aria-hidden="true" />
            <span>
              تاريخ الانضمام إلى صحوة:{" "}
              <strong>{joinedOn ? displayDate(joinedOn) : "غير مسجل"}</strong>
            </span>
            {editable && volunteerId && (
              <button type="button" className="team-text-button" onClick={() => { setJoinedInput(joinedOn || ""); setEditingJoined((v) => !v); }}>
                تحديث
              </button>
            )}
          </p>
        </div>
        {editable && volunteerId && (
          <button
            type="button"
            className="team-button team-button-secondary"
            onClick={() => {
              setAddingPast((v) => !v);
              setStartsOn("");
              setEndsOn("");
              setNotes("");
            }}
          >
            <Plus size={14} aria-hidden="true" />
            إضافة فترة سابقة
          </button>
        )}
      </div>

      {editingJoined && (
        <form className="p-3 rounded-xl border border-[var(--line)] bg-[#fffaf5] flex flex-wrap items-end gap-3" onSubmit={saveJoinedOn}>
          <label className="team-field">
            <span>تاريخ الانضمام إلى صحوة</span>
            <input type="date" value={joinedInput} onChange={(e) => setJoinedInput(e.target.value)} />
          </label>
          <button type="submit" className="team-button" disabled={busy}>حفظ</button>
          <button type="button" className="team-button team-button-secondary" onClick={() => setEditingJoined(false)}>إلغاء</button>
        </form>
      )}

      {addingPast && (
        <form className="p-4 rounded-xl border border-[var(--line)] bg-[#fffaf5] space-y-3" onSubmit={addPastRole}>
          <strong className="block text-sm text-brand-primary">تسجيل دور أو عضوية سابقة</strong>
          <div className="team-form-grid">
            <label className="team-field">
              <span>الدور *</span>
              <select required value={pastRoleId} onChange={(e) => setPastRoleId(e.target.value)}>
                <option value="">اختر الدور…</option>
                {PLATFORM_ROLES.map((r) => (
                  <option key={r.id} value={r.id}>{r.title}</option>
                ))}
              </select>
            </label>
            <label className="team-field">
              <span>الجامعة (إن وجدت)</span>
              <select value={pastUniversity} onChange={(e) => setPastUniversity(e.target.value)}>
                <option value="">مركزي / حسب الدور</option>
                {UNIVERSITIES.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </label>
            <label className="team-field">
              <span>تاريخ البداية (اختياري)</span>
              <input type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
            </label>
            <label className="team-field">
              <span>تاريخ النهاية (اختياري)</span>
              <input type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
            </label>
          </div>
          <label className="team-field">
            <span>ملاحظات إدارية اختيارية</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
          </label>
          <div className="flex gap-2">
            <button type="submit" className="team-button" disabled={busy}>
              {busy && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
              حفظ الفترة السابقة
            </button>
            <button type="button" className="team-button team-button-secondary" onClick={() => setAddingPast(false)}>
              إلغاء
            </button>
          </div>
        </form>
      )}

      {error && <p className="team-error" role="alert">{error}</p>}

      {items.length === 0 ? (
        <p className="platform-muted">لا توجد أدوار مسجلة في السجل التنظيمي بعد.</p>
      ) : (
        <ol className="relative border-r-2 border-[var(--line)] mr-1.5 list-none p-0 m-0">
          {active.map((i) => renderEntry(i, true))}
          {past.map((i) => renderEntry(i, false))}
        </ol>
      )}
    </section>
  );
}

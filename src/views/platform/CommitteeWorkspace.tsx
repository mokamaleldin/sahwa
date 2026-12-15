"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CalendarDays, Plus, UserRound, Archive, BookOpen, GraduationCap, MapPin, Search } from "lucide-react";
import { normalizeSearch, todayInIstanbul } from "../../../shared/team-options.js";
import { displayDate, teamRequest } from "../../lib/team";
import TeamDialog from "../../components/Team/TeamDialog";

type Flow = {
  label: string; add: string; title: string; context: string;
  details: string; outcome: string; stages: string[];
};
type Entry = {
  id: string; revision: number; kind: string;
  data: {
    title: string; context: string; details: string; outcome: string; stage: string;
    track: string; assigneeId: string; due: string; nextStep: string; archived: boolean;
  };
};
type Workspace = {
  manage: boolean; tracks: string[]; workflows: Record<string, Flow>;
  people: { id: string; name: string }[]; records: Entry[];
};
const icons = { needs: Search, programs: BookOpen, campuses: MapPin, training: GraduationCap };

function Editor({ onClose, onSave, entry, kind, workspace, url }: {
  onClose: () => void; onSave: (row: Entry) => void; entry: Entry | null;
  kind: string; workspace: Workspace; url: string;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const flow = workspace.workflows[kind];
  const d = entry?.data;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      const saved = await teamRequest<Entry>({
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...Object.fromEntries(form), archived: form.has("archived"), kind, id: entry?.id, revision: entry?.revision }),
      }, url);
      onSave(saved);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّر حفظ المتابعة.");
      setSaving(false);
    }
  }
  return <TeamDialog title={entry ? "تعديل المتابعة" : flow.add} onClose={onClose} busy={saving}>
    <form className="team-form-body platform-form" onSubmit={submit}>
      <p className="platform-muted">يظهر السجل لأعضاء اللجنة والإدارة العامة. تجنّب تسجيل بيانات شخصية أو إجابات فردية للاستبيانات.</p>
      <label className="team-field"><span>{flow.title} *</span><input required name="title" defaultValue={d?.title} maxLength={160} /></label>
      <label className="team-field"><span>{flow.context}</span><input name="context" defaultValue={d?.context} maxLength={160} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="team-field"><span>المسار</span><select name="track" defaultValue={d?.track || "مشترك"}>
          {workspace.tracks.map(t => <option key={t}>{t}</option>)}
        </select></label>
        <label className="team-field"><span>المرحلة</span><select name="stage" defaultValue={d?.stage}>
          {flow.stages.map(s => <option key={s}>{s}</option>)}
        </select></label>
      </div>
      <label className="team-field"><span>{flow.details}</span><textarea name="details" defaultValue={d?.details} maxLength={2500} /></label>
      <label className="team-field"><span>الخطوة التالية</span><input name="nextStep" defaultValue={d?.nextStep} maxLength={300} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="team-field"><span>المكلّف بالمتابعة</span><select name="assigneeId" defaultValue={d?.assigneeId}>
          <option value="">دون تكليف</option>
          {workspace.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>
        <label className="team-field"><span>موعد المتابعة</span><input name="due" type="date" defaultValue={d?.due} /></label>
      </div>
      <label className="team-field"><span>{flow.outcome}</span><textarea name="outcome" defaultValue={d?.outcome} maxLength={2500} /></label>
      {entry && <label className="flex gap-2 items-center"><input type="checkbox" name="archived" defaultChecked={d?.archived} />نقل إلى الأرشيف</label>}
      {error && <p role="alert" className="team-error">{error}</p>}
      <div className="team-dialog-footer">
        <button className="team-button" disabled={saving}>{saving ? "جارٍ الحفظ…" : "حفظ المتابعة"}</button>
        <button className="team-button team-button-secondary" type="button" onClick={onClose} disabled={saving}>إلغاء</button>
      </div>
    </form>
  </TeamDialog>;
}

export default function CommitteeWorkspace({ team }: { team: string }) {
  const url = "/api/committees?team=" + team;
  const research = team === "programs";
  const [workspace, setWorkspace] = useState<Workspace>();
  const [error, setError] = useState("");
  const [kind, setKind] = useState(research ? "needs" : "campuses");
  const [stage, setStage] = useState("");
  const [query, setQuery] = useState("");
  const [archive, setArchive] = useState(false);
  const [editor, setEditor] = useState<Entry | null | undefined>();
  useEffect(() => {
    const controller = new AbortController();
    teamRequest<Workspace>({ signal: controller.signal }, url).then(setWorkspace).catch(e => {
      if (!controller.signal.aborted) setError(e.message);
    });
    return () => controller.abort();
  }, [url]);

  if (error) return <p className="team-error" role="alert">{error}</p>;
  if (!workspace) return <p role="status">جارٍ تحميل السجلات…</p>;
  const flow = workspace.workflows[kind];
  const today = todayInIstanbul();
  const names = new Map(workspace.people.map(p => [p.id, p.name]));
  const records = workspace.records.filter(r => r.kind === kind && r.data.archived === archive);
  const visible = records.filter(({ data: d }) => (!stage || stage === d.stage) &&
    normalizeSearch([d.title, d.context, d.track, d.nextStep, names.get(d.assigneeId)].join(" ")).includes(normalizeSearch(query)))
    .sort((a,b) => (a.data.due || "9999").localeCompare(b.data.due || "9999"));
  function selectTab(tab: string, archived = false) {
    setKind(tab); setQuery(""); setStage(""); setArchive(archived);
  }
  function saved(row: Entry) {
    setWorkspace(prev => prev && ({ ...prev, records: [row, ...prev.records.filter(r => r.id !== row.id)] }));
    selectTab(row.kind, row.data.archived);
    setEditor(undefined);
  }
  return <section>
    <header className="flex flex-wrap items-center justify-between gap-4 mb-6">
      <div>
        <h1 className="font-heading text-2xl text-brand-primary mb-1">{research ? "البرامج والبحوث" : "التوسع والتدريب"}</h1>
        <p className="platform-muted">{research ? "من رصد احتياجات الطلاب إلى إعداد البرامج ومتابعة أثرها مع فريق الأنشطة." : "متابعة تأسيس الفرق الجامعية وتأهيلها. اعتماد الفروع وتعيين المسؤولين من اختصاص الإدارة."}</p>
      </div>
      {workspace.manage && <button className="team-button" onClick={() => setEditor(null)}><Plus size={17}/>{flow.add}</button>}
    </header>
    <div className="grid grid-cols-2 gap-2 mb-5 sm:flex">
      {Object.entries(workspace.workflows).map(([id, w]) => {
        const Icon = icons[id as keyof typeof icons];
        return <button key={id} aria-pressed={kind === id} className={"team-button committee-tab " + (kind === id ? "" : "team-button-secondary")} onClick={() => selectTab(id)}>
          <Icon size={17} className="hidden sm:block"/><span>{w.label} · {workspace.records.filter(r => r.kind === id && !r.data.archived).length}</span>
        </button>;
      })}
    </div>
    <div className="flex flex-wrap items-end gap-3 mb-5">
      <label className="team-field flex-1 basis-56"><span>بحث</span><input type="search" placeholder="العنوان أو الجامعة أو المكلّف" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <label className="team-field flex-1 basis-40"><span>المرحلة</span><select value={stage} onChange={e => setStage(e.target.value)}>
        <option value="">كل المراحل</option>{flow.stages.map(s => <option key={s}>{s}</option>)}
      </select></label>
      <button aria-pressed={archive} className={"team-button " + (archive ? "" : "team-button-secondary")} onClick={() => selectTab(kind, !archive)}><Archive size={16}/>{archive ? "العودة للسجل" : "الأرشيف"}</button>
    </div>
    {!visible.length && <div className="platform-card text-center">
      <h2 className="font-heading">{query || stage ? "لا توجد نتائج مطابقة" : archive ? "الأرشيف فارغ" : "لا توجد سجلات بعد"}</h2>
      {!archive && !query && !stage && <p>{({
        needs: "ابدأ بمشكلة متكررة لاحظها فريق الجامعة، وحدد كيف ستتحقق منها.",
        programs: "سجّل فكرة البرنامج والفئة المستهدفة قبل مراجعة المحتوى مع مختص.",
        campuses: "سجّل الجامعة والمدينة وحدد أول خطوة للتواصل مع الطلاب.",
        training: "حدد المهارة التي يحتاجها الفريق وكيف ستقيس تحسّنها بعد التدريب.",
      } as Record<string,string>)[kind]}</p>}
    </div>}
    <div className="platform-grid">
      {visible.map(row => {
        const d = row.data;
        const late = !archive && d.due && d.due < today && d.stage !== flow.stages.at(-1);
        return <article key={row.id} className="platform-card break-words">
          <div className="platform-chips mb-3">
            <span className="platform-chip">{d.stage}</span>
            <span className="platform-chip platform-chip-muted">{d.track}</span>
            {late && <span className="platform-chip platform-chip-gold">تأخرت المتابعة</span>}
          </div>
          <h2 className="font-heading">{d.title}</h2>
          {d.context && <p>{d.context}</p>}
          {d.nextStep && <div className="platform-item my-3"><strong>الخطوة التالية</strong><p>{d.nextStep}</p></div>}
          <div className="flex flex-wrap gap-4 my-3 platform-muted">
            <span className="flex items-center gap-1"><UserRound size={15}/>{d.assigneeId ? names.get(d.assigneeId) || "عضو سابق" : "دون تكليف"}</span>
            {d.due && <span className="flex items-center gap-1"><CalendarDays size={15}/>{displayDate(d.due)}</span>}
          </div>
          {(d.details || d.outcome) && <details className="mb-3">
            <summary className="cursor-pointer text-brand-primary">التفاصيل والنتائج</summary>
            {(["details","outcome"] as const).map(key => d[key] && <div className="mt-3" key={key}><strong>{flow[key]}</strong><p className="whitespace-pre-wrap">{d[key]}</p></div>)}
          </details>}
          {workspace.manage && <button className="team-text-button" onClick={() => setEditor(row)}>تعديل المتابعة</button>}
        </article>;
      })}
    </div>
    {editor !== undefined && <Editor entry={editor} url={url} workspace={workspace} kind={kind} onClose={() => setEditor(undefined)} onSave={saved} />}
  </section>;
}

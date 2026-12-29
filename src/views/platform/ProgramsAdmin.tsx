"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import PageHeading from "../../components/shared/PageIdentity";
import { teamRequest } from "../../lib/team";

interface Payload {
  program: { id: string; name: string; subtitle: string; status: string };
  categories: Array<{ id: string; title: string }>;
  tasks: Array<{ id: string; title: string; points: number; categoryTitle: string }>;
}

const apiPost = (body: Record<string, unknown>) =>
  teamRequest<Record<string, unknown>>(
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    "/api/admin/programs",
  );

export default function ProgramsAdmin() {
  const slug = "ramadan";
  const [data, setData] = useState<Payload | null>(null);
  const [name, setName] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [visible, setVisible] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskPoints, setTaskPoints] = useState(1);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const p = await teamRequest<Payload>({}, `/api/admin/programs?slug=${slug}`);
      setData(p);
      setName(p.program.name);
      setSubtitle(p.program.subtitle || "");
      setVisible(p.program.status === "active");
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر التحميل.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiPost({ slug, programId: data?.program.id, ...body });
      setNotice(ok);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر التنفيذ.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <main className="app-shell pt-24 pb-12">
        <div className="page-container text-center py-16 text-gray-500">
          {error || <Loader2 className="mx-auto animate-spin" size={26} />}
        </div>
      </main>
    );
  }

  return (
    <main className="app-shell pt-24 pb-12">
      <div className="page-container max-w-2xl space-y-6">
        <PageHeading title="البرنامج التفاعلي" description="الاسم والظهور والمهام اليومية." />
        {notice && <p className="text-sm text-green-800">{notice}</p>}
        {error && <p className="text-sm text-red-700">{error}</p>}

        <form
          className="platform-card space-y-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void run(
              {
                action: "update-program",
                name,
                subtitle,
                status: visible ? "active" : "hidden",
                isPublic: visible,
                showOnHome: visible,
                showInNav: visible,
              },
              "تم الحفظ.",
            );
          }}
        >
          <label className="block text-sm">
            اسم البرنامج
            <input className="team-input mt-1 w-full" value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label className="block text-sm">
            وصف قصير
            <input className="team-input mt-1 w-full" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
            إظهار البرنامج في الموقع
          </label>
          <button type="submit" disabled={busy} className="team-button">حفظ</button>
        </form>

        <section className="platform-card space-y-4">
          <h2 className="font-heading text-base text-brand-primary m-0">المهام اليومية ({data.tasks.length})</h2>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void run(
                {
                  action: "save-task",
                  categoryId: data.categories[0]?.id,
                  title: taskTitle,
                  points: taskPoints,
                  isDaily: true,
                  status: "published",
                },
                "تمت إضافة المهمة.",
              ).then(() => setTaskTitle(""));
            }}
          >
            <input className="team-input flex-1 min-w-[10rem]" required placeholder="عنوان المهمة" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
            <input className="team-input w-24" type="number" min={0} max={500} value={taskPoints} onChange={(e) => setTaskPoints(Number(e.target.value))} aria-label="النقاط" />
            <button type="submit" disabled={busy} className="team-button inline-flex items-center gap-1">
              <Plus size={14} /> إضافة
            </button>
          </form>
          <ul className="divide-y divide-[#752026]/10 text-sm">
            {data.tasks.map((t) => (
              <li key={t.id} className="py-2 flex justify-between gap-2">
                <span>{t.title} <span className="text-gray-500">(+{t.points})</span></span>
                <button type="button" aria-label="حذف" onClick={() => void run({ action: "delete-task", taskId: t.id }, "تم الحذف.")} className="text-red-700">
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}

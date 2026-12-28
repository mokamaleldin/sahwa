"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  ExternalLink,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Trophy,
  Users,
} from "lucide-react";
import PageHeading from "../../components/shared/PageIdentity";
import { teamRequest } from "../../lib/team";

type TabId = "overview" | "students" | "settings" | "content" | "competitions" | "points";

interface AdminPayload {
  capabilities: {
    manage: boolean;
    content: boolean;
    participants: boolean;
    competitions: boolean;
    points: boolean;
    settings: boolean;
  };
  programs: Array<{
    id: string;
    slug: string;
    name: string;
    subtitle: string;
    description: string;
    status: string;
    startDate: string;
    endDate: string;
    timezone: string;
    isPublic: boolean;
    showOnHome: boolean;
    showInNav: boolean;
    registrationOpen: boolean;
    submissionsOpen: boolean;
    rankingsVisible: boolean;
    features: Record<string, boolean>;
  }>;
  program: AdminPayload["programs"][number] | null;
  season: { id: string; title: string } | null;
  overview: {
    totalParticipants: number;
    activeParticipants: number;
    todayActiveParticipants: number;
    participatingUniversities: number;
    completedTasks: number;
    completedPuzzles: number;
    totalPoints: number;
    participantPoints: number;
    universityDirectPoints: number;
    completedChallenges: number;
    quizAttempts: number;
  };
  categories: Array<{ id: string; slug: string; title: string; description: string }>;
  tasks: Array<{ id: string; categoryId: string | null; categoryTitle: string | null; title: string; description: string; points: number; isDaily: boolean; status: string; puzzleWeight: number }>;
  challenges: Array<{ id: string; challengeType: string; title: string; metricType: string; targetCount: number; bonusPoints: number; status: string }>;
  quizzes: Array<{ id: string; category: string; question: string; options: string[]; correctIndex: number; explanation: string; publishDate: string; points: number; status: string }>;
  series: Array<{ id: string; title: string; description: string; completionBonusPoints: number; status: string; episodes: Array<{ id: string; title: string; episodeOrder: number; points: number }> }>;
  puzzles: Array<{ id: string; title: string; imageUrl: string; pieceCount: number; sortOrder: number; isActive: boolean; completionBehavior: string }>;
  announcements: Array<{ id: string; title: string; body: string; isPublic: boolean; publishedAt: string }>;
  tournaments: Array<{
    id: string;
    title: string;
    division: string;
    format: string;
    status: string;
    teams: Array<{ id: string; university: string; teamName: string; status: string }>;
    matches: Array<{
      id: string;
      roundLabel: string;
      homeTeamName: string | null;
      homeUniversity: string | null;
      awayTeamName: string | null;
      awayUniversity: string | null;
      homeScore: number | null;
      awayScore: number | null;
      status: string;
      winnerBonusPoints: number;
    }>;
  }>;
  communityProjects: Array<{
    id: string;
    university: string;
    title: string;
    problemDescription: string;
    proposedSolution: string;
    status: string;
    approvedPoints: number;
    isPublic: boolean;
  }>;
  leaderboard: {
    season: Array<{ rank: number; university: string; totalPoints: number; participantPoints: number; universityDirectPoints: number; participantCount: number }>;
  };
  ledger: Array<{
    id: string;
    participantName: string;
    university: string;
    scope: string;
    sourceType: string;
    points: number;
    activityDate: string;
    reason: string;
    createdBy: string;
    reversedAt: string | null;
  }>;
  participants: Array<{ id: string; accountId: string; fullName: string; university: string; totalPoints: number; completedTasksCount: number; currentStreak: number }>;
  students: Array<{
    accountId: string;
    fullName: string;
    email: string;
    phoneE164: string;
    university: string;
    accountType: string;
    volunteerId: string | null;
    accountStatus: string;
    emailVerifiedAt: string | null;
    deletionRequestedAt: string | null;
    isDemo: boolean;
  }>;
  universityRequests: Array<{ id: string; universityName: string; city: string; requesterEmail: string; status: string }>;
  unlinkedVolunteers: Array<{ id: string; fullName: string; university: string }>;
}

const apiPost = (body: Record<string, unknown>) =>
  teamRequest<Record<string, unknown>>(
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    "/api/admin/programs",
  );

export default function ProgramsAdmin() {
  const [slug, setSlug] = useState("ramadan");
  const [tab, setTab] = useState<TabId>("overview");
  const [data, setData] = useState<AdminPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Student filters
  const [studentQuery, setStudentQuery] = useState("");
  const [studentUni, setStudentUni] = useState("");
  const [linkTarget, setLinkTarget] = useState<Record<string, string>>({});

  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState<AdminPayload["program"] | null>(null);

  // Content quick-add forms
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskCategory, setTaskCategory] = useState("");
  const [taskPoints, setTaskPoints] = useState(1);

  const [challengeTitle, setChallengeTitle] = useState("");
  const [challengeType, setChallengeType] = useState("extended");
  const [challengeMetric, setChallengeMetric] = useState("tasks_count");
  const [challengeTarget, setChallengeTarget] = useState(5);
  const [challengeBonus, setChallengeBonus] = useState(10);

  const [quizQ, setQuizQ] = useState("");
  const [quizOpts, setQuizOpts] = useState("الخيار الأول\nالخيار الثاني\nالخيار الثالث");
  const [quizCorrect, setQuizCorrect] = useState(0);
  const [quizExplain, setQuizExplain] = useState("");
  const [quizPoints, setQuizPoints] = useState(2);

  const [puzzleTitle, setPuzzleTitle] = useState("");
  const [puzzlePieces, setPuzzlePieces] = useState(9);
  const [puzzleImg, setPuzzleImg] = useState("");

  const [seriesTitle, setSeriesTitle] = useState("");
  const [seriesBonus, setSeriesBonus] = useState(10);
  const [epSeriesId, setEpSeriesId] = useState("");
  const [epTitle, setEpTitle] = useState("");
  const [epUrl, setEpUrl] = useState("");

  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");

  // Points adjustment
  const [adjScope, setAdjScope] = useState<"university" | "participant">("university");
  const [adjUni, setAdjUni] = useState("استنيا");
  const [adjParticipant, setAdjParticipant] = useState("");
  const [adjPoints, setAdjPoints] = useState(10);
  const [adjReason, setAdjReason] = useState("");

  // Football quick add
  const [tournTitle, setTournTitle] = useState("");
  const [tournDivision, setTournDivision] = useState("youth");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await teamRequest<AdminPayload>({}, `/api/admin/programs?slug=${encodeURIComponent(slug)}`);
      setData(payload);
      setSettingsDraft(payload.program);
      if (payload.categories.length && !taskCategory) setTaskCategory(payload.categories[0].id);
      if (payload.series.length && !epSeriesId) setEpSeriesId(payload.series[0].id);
      if (payload.participants.length && !adjParticipant) setAdjParticipant(payload.participants[0].id);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تحميل لوحة إدارة البرامج.");
    } finally {
      setLoading(false);
    }
  }, [slug, taskCategory, epSeriesId, adjParticipant]);

  useEffect(() => {
    void load();
  }, [load]);

  async function runAction(body: Record<string, unknown>, successMsg: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiPost({ slug, programId: data?.program?.id, ...body });
      setNotice(successMsg);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تنفيذ العملية.");
    } finally {
      setBusy(false);
    }
  }

  const filteredStudents = useMemo(() => {
    if (!data) return [];
    const q = studentQuery.trim().toLowerCase();
    return data.students.filter((st) => {
      if (studentUni && st.university !== studentUni) return false;
      if (!q) return true;
      return (
        st.fullName.toLowerCase().includes(q) ||
        (st.email || "").toLowerCase().includes(q) ||
        (st.phoneE164 || "").includes(q)
      );
    });
  }, [data, studentQuery, studentUni]);

  if (loading && !data) {
    return (
      <main className="app-shell pt-24 pb-12">
        <div className="page-container text-center py-16 text-gray-500">
          <Loader2 className="mx-auto animate-spin mb-2" size={26} />
          جارٍ تحميل إدارة البرامج…
        </div>
      </main>
    );
  }

  if (!data || !data.program) {
    return (
      <main className="app-shell pt-24 pb-12">
        <div className="page-container">
          <p className="platform-alert">{error || "لا توجد برامج متاحة."}</p>
        </div>
      </main>
    );
  }

  const { program, overview, capabilities } = data;

  return (
    <main className="app-shell pt-24 pb-12">
      <div className="page-container space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <PageHeading
            title="إدارة البرامج التفاعلية"
            description="التحكم الكامل في برنامج صحوة الرمضاني والبرامج الطلابية، الحسابات، المحتوى، المسابقات، وسجل النقاط."
          />
          <div className="flex flex-wrap items-center gap-2">
            {data.programs.length > 1 && (
              <select
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="team-input"
                style={{ width: "auto" }}
              >
                {data.programs.map((p) => (
                  <option key={p.id} value={p.slug}>{p.name}</option>
                ))}
              </select>
            )}
            <Link
              href={program.slug === "ramadan" ? "/ramadan" : `/programs/${program.slug}`}
              target="_blank"
              className="team-button team-button-secondary inline-flex items-center gap-1.5"
            >
              معاينة الصفحة العامة <ExternalLink size={14} />
            </Link>
          </div>
        </div>

        {notice && <p role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900">{notice}</p>}
        {error && <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800">{error}</p>}

        {/* Admin Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[#752026]/12 pb-3">
          {[
            { id: "overview", label: "نظرة عامة", icon: Layers, show: true },
            { id: "students", label: `الطلاب (${data.students.length})`, icon: Users, show: capabilities.participants },
            { id: "settings", label: "إعدادات الظهور", icon: Settings, show: capabilities.settings },
            { id: "content", label: "المحتوى والبازل", icon: BookOpen, show: capabilities.content },
            { id: "competitions", label: "المسابقات", icon: Trophy, show: capabilities.competitions },
            { id: "points", label: "سجل النقاط", icon: Award, show: capabilities.points },
          ]
            .filter((t) => t.show)
            .map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id as TabId)}
                  className={`tap-target inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                    tab === t.id ? "bg-[#752026] text-[#F2E9E2]" : "bg-white border border-[#752026]/15 text-[#350E15] hover:bg-[#F2E9E2]/60"
                  }`}
                >
                  <Icon size={15} /> {t.label}
                </button>
              );
            })}
        </div>

        {/* OVERVIEW TAB */}
        {tab === "overview" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: "إجمالي المشاركين", value: overview.totalParticipants },
                { label: "المشاركون النشطون", value: overview.activeParticipants },
                { label: "الجامعات المشاركة", value: overview.participatingUniversities },
                { label: "المهام المنجزة", value: overview.completedTasks },
                { label: "إجمالي النقاط", value: overview.totalPoints },
                { label: "نقاط الطلاب الفردية", value: overview.participantPoints },
                { label: "نقاط الجامعات المباشرة", value: overview.universityDirectPoints },
                { label: "البازل والتحديات", value: `${overview.completedPuzzles} بازل / ${overview.completedChallenges} تحدٍ` },
              ].map((stat) => (
                <div key={stat.label} className="platform-card">
                  <div className="text-xs text-gray-500">{stat.label}</div>
                  <div className="text-2xl font-extrabold text-[#752026] mt-1">{stat.value}</div>
                </div>
              ))}
            </div>

            <section className="platform-card space-y-3">
              <h2 className="font-heading text-base text-brand-primary m-0">تقرير ترتيب الجامعات (تفصيل النقاط الفردية والمباشرة)</h2>
              {data.leaderboard.season.length === 0 ? (
                <p className="platform-muted text-sm">لا توجد نقاط مسجلة في هذا الموسم بعد.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-right">
                    <thead>
                      <tr className="border-b border-[#752026]/15 text-xs text-gray-500">
                        <th className="py-2">#</th>
                        <th className="py-2">الجامعة</th>
                        <th className="py-2">المشاركون</th>
                        <th className="py-2">نقاط الطلاب</th>
                        <th className="py-2">جوائز الجامعة المباشرة</th>
                        <th className="py-2">الإجمالي</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#752026]/10">
                      {data.leaderboard.season.map((r) => (
                        <tr key={r.university}>
                          <td className="py-2.5 font-bold">{r.rank}</td>
                          <td className="py-2.5 font-semibold">{r.university}</td>
                          <td className="py-2.5">{r.participantCount}</td>
                          <td className="py-2.5">{r.participantPoints}</td>
                          <td className="py-2.5">{r.universityDirectPoints}</td>
                          <td className="py-2.5 font-extrabold text-[#752026]">{r.totalPoints}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* STUDENTS MANAGEMENT TAB */}
        {tab === "students" && (
          <div className="space-y-6">
            <section className="platform-card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-heading text-base text-brand-primary m-0">إدارة حسابات الطلاب وربطها بسجل المتطوعين</h2>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="search"
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="بحث بالاسم أو البريد أو الهاتف…"
                    className="team-input"
                    style={{ width: "220px" }}
                  />
                  <input
                    type="text"
                    value={studentUni}
                    onChange={(e) => setStudentUni(e.target.value)}
                    placeholder="تصفية بالجامعة"
                    className="team-input"
                    style={{ width: "160px" }}
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead>
                    <tr className="border-b border-[#752026]/15 text-xs text-gray-500">
                      <th className="py-2">الاسم</th>
                      <th className="py-2">الجامعة</th>
                      <th className="py-2">التواصل</th>
                      <th className="py-2">النوع / الحالة</th>
                      <th className="py-2">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#752026]/10">
                    {filteredStudents.map((st) => (
                      <tr key={st.accountId}>
                        <td className="py-2.5">
                          <div className="font-semibold">{st.fullName}</div>
                          {st.isDemo && <span className="text-[10px] rounded bg-amber-100 text-amber-800 px-1.5 py-0.5">تجريبي</span>}
                          {st.deletionRequestedAt && <span className="text-[10px] rounded bg-red-100 text-red-800 px-1.5 py-0.5 mr-1">طلب حذف</span>}
                        </td>
                        <td className="py-2.5">{st.university || "—"}</td>
                        <td className="py-2.5 text-xs" dir="ltr">
                          <div>{st.email}</div>
                          <div className="text-gray-500">{st.phoneE164}</div>
                        </td>
                        <td className="py-2.5 text-xs">
                          <span className="platform-chip-muted">{st.accountType === "volunteer" ? "متطوع مرتبط" : "طالب"}</span>{" "}
                          <span className={st.accountStatus === "active" ? "text-emerald-700 font-semibold" : "text-red-700 font-semibold"}>
                            {st.accountStatus === "active" ? "نشط" : "موقوف"}
                          </span>
                        </td>
                        <td className="py-2.5 space-y-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(
                                {
                                  action: "set-student-status",
                                  accountId: st.accountId,
                                  status: st.accountStatus === "active" ? "suspended" : "active",
                                },
                                "تم تحديث حالة الحساب.",
                              )
                            }
                            className="text-xs underline text-[#752026]"
                          >
                            {st.accountStatus === "active" ? "تقييد/إيقاف" : "إعادة تفعيل"}
                          </button>

                          {capabilities.manage && !st.volunteerId && data.unlinkedVolunteers.length > 0 && (
                            <div className="flex items-center gap-1.5">
                              <select
                                value={linkTarget[st.accountId] || ""}
                                onChange={(e) => setLinkTarget({ ...linkTarget, [st.accountId]: e.target.value })}
                                className="team-input text-xs py-1"
                                style={{ width: "160px" }}
                              >
                                <option value="">ربط بسجل متطوع…</option>
                                {data.unlinkedVolunteers.map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.fullName} ({v.university})
                                  </option>
                                ))}
                              </select>
                              {linkTarget[st.accountId] && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void runAction(
                                      { action: "link-student-volunteer", accountId: st.accountId, volunteerId: linkTarget[st.accountId] },
                                      "تم ربط الحساب الطلابي بسجل المتطوع بنجاح.",
                                    )
                                  }
                                  className="rounded-lg bg-[#752026] px-2.5 py-1 text-xs text-white"
                                >
                                  ربط
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Pending University Requests */}
            {data.universityRequests.length > 0 && (
              <section className="platform-card space-y-3">
                <h2 className="font-heading text-base text-brand-primary m-0">طلبات إضافة جامعات جديدة</h2>
                <div className="space-y-2">
                  {data.universityRequests.map((req) => (
                    <div key={req.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#752026]/12 p-3 text-sm">
                      <div>
                        <strong>{req.universityName}</strong> {req.city && `(${req.city})`} — <span className="text-xs text-gray-500">{req.requesterEmail}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs platform-chip-muted">{req.status}</span>
                        {req.status === "pending" && (
                          <>
                            <button
                              type="button"
                              onClick={() => void runAction({ action: "review-university-request", requestId: req.id, status: "approved" }, "تم اعتماد الجامعة وإضافتها لقائمة الجامعات.")}
                              className="rounded-lg bg-emerald-700 px-3 py-1 text-xs text-white"
                            >
                              اعتماد
                            </button>
                            <button
                              type="button"
                              onClick={() => void runAction({ action: "review-university-request", requestId: req.id, status: "rejected" }, "تم رفض الطلب.")}
                              className="rounded-lg bg-red-700 px-3 py-1 text-xs text-white"
                            >
                              رفض
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* SETTINGS & VISIBILITY TAB */}
        {tab === "settings" && settingsDraft && (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void runAction({ action: "update-program", ...settingsDraft }, "تم حفظ إعدادات البرنامج والظهور بنجاح.");
            }}
            className="platform-card space-y-5"
          >
            <h2 className="font-heading text-base text-brand-primary m-0 flex items-center gap-2">
              <ShieldCheck size={18} /> إعدادات البرنامج والتحكم بالظهور
            </h2>
            <p className="text-xs text-gray-500 m-0">
              إخفاء البرنامج أو تغيير حالته إلى مكتمل أو مؤرشف يحافظ على جميع حسابات المشاركين وإنجازاتهم وسجل النقاط دون حذف.
            </p>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">اسم البرنامج (قابل للتعديل)</label>
                <input
                  type="text"
                  className="team-input"
                  value={settingsDraft.name}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, name: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">الرابط المختصر (Slug)</label>
                <input
                  type="text"
                  dir="ltr"
                  className="team-input"
                  value={settingsDraft.slug}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, slug: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">العنوان الفرعي</label>
                <input
                  type="text"
                  className="team-input"
                  value={settingsDraft.subtitle}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, subtitle: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">حالة البرنامج</label>
                <select
                  className="team-input"
                  value={settingsDraft.status}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, status: e.target.value })}
                >
                  <option value="draft">مسودة (Draft)</option>
                  <option value="coming_soon">قريبًا (Coming Soon)</option>
                  <option value="active">نشط (Active)</option>
                  <option value="completed">مكتمل (Completed)</option>
                  <option value="archived">مؤرشف (Archived)</option>
                  <option value="hidden">مخفي (Hidden)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">المنطقة الزمنية</label>
                <input
                  type="text"
                  dir="ltr"
                  className="team-input"
                  value={settingsDraft.timezone}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, timezone: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">تاريخ البداية</label>
                <input
                  type="date"
                  className="team-input"
                  value={settingsDraft.startDate}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, startDate: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">تاريخ النهاية</label>
                <input
                  type="date"
                  className="team-input"
                  value={settingsDraft.endDate}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, endDate: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#752026]/10">
              <div className="text-xs font-bold text-[#752026]">ضوابط الظهور والمشاركة (مطبقة على مستوى الخادم)</div>
              <div className="grid sm:grid-cols-3 gap-3 text-sm">
                {[
                  { key: "isPublic", label: "متاح للجمهور العام" },
                  { key: "showOnHome", label: "الظهور في الصفحة الرئيسية" },
                  { key: "showInNav", label: "الظهور في القائمة العلوية" },
                  { key: "registrationOpen", label: "فتح تسجيل الطلاب" },
                  { key: "submissionsOpen", label: "فتح تسجيل الإنجازات" },
                  { key: "rankingsVisible", label: "إظهار ترتيب الجامعات" },
                ].map((opt) => (
                  <label key={opt.key} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsDraft[opt.key as keyof typeof settingsDraft])}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, [opt.key]: e.target.checked })}
                      className="h-4 w-4 accent-[#752026]"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#752026]/10">
              <div className="text-xs font-bold text-[#752026]">الوحدات والمزايا المفعّلة (Feature Flags)</div>
              <div className="grid sm:grid-cols-4 gap-3 text-sm">
                {[
                  { key: "tasks", label: "المهام اليومية" },
                  { key: "puzzles", label: "البازل الشخصي" },
                  { key: "streaks", label: "سلاسل الالتزام" },
                  { key: "challenges", label: "التحديات" },
                  { key: "quizzes", label: "السؤال اليومي" },
                  { key: "series", label: "السلاسل التعليمية" },
                  { key: "football", label: "بطولة كرة القدم" },
                  { key: "communityProjects", label: "تحدي الأثر المجتمعي" },
                ].map((f) => (
                  <label key={f.key} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsDraft.features?.[f.key])}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          features: { ...(settingsDraft.features || {}), [f.key]: e.target.checked },
                        })
                      }
                      className="h-4 w-4 accent-[#752026]"
                    />
                    {f.label}
                  </label>
                ))}
              </div>
            </div>

            <button type="submit" disabled={busy} className="team-button inline-flex items-center gap-2">
              <Save size={16} /> حفظ الإعدادات
            </button>
          </form>
        )}

        {/* CONTENT MANAGEMENT TAB */}
        {tab === "content" && (
          <div className="grid lg:grid-cols-2 gap-6">
            {/* Tasks */}
            <section className="platform-card space-y-4">
              <h2 className="font-heading text-base text-brand-primary m-0">المهام اليومية ({data.tasks.length})</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(
                    { action: "save-task", categoryId: taskCategory, title: taskTitle, description: taskDesc, points: taskPoints, isDaily: true, status: "published" },
                    "تمت إضافة المهمة ونشرها.",
                  ).then(() => {
                    setTaskTitle("");
                    setTaskDesc("");
                  });
                }}
                className="space-y-2.5"
              >
                <div className="grid sm:grid-cols-2 gap-2">
                  <select value={taskCategory} onChange={(e) => setTaskCategory(e.target.value)} className="team-input">
                    {data.categories.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                  <input type="number" min={0} max={500} value={taskPoints} onChange={(e) => setTaskPoints(Number(e.target.value))} className="team-input" placeholder="النقاط" />
                </div>
                <input type="text" required value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="عنوان المهمة" className="team-input" />
                <input type="text" value={taskDesc} onChange={(e) => setTaskDesc(e.target.value)} placeholder="وصف مختصر (اختياري)" className="team-input" />
                <button type="submit" disabled={busy} className="team-button inline-flex items-center gap-1.5 text-xs">
                  <Plus size={14} /> إضافة مهمة
                </button>
              </form>
              <div className="divide-y divide-[#752026]/10 max-h-64 overflow-y-auto">
                {data.tasks.map((t) => (
                  <div key={t.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <strong>{t.title}</strong> <span className="text-gray-500">({t.categoryTitle} • +{t.points})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void runAction({ action: "delete-task", taskId: t.id }, "تم حذف المهمة.")}
                      className="text-red-700 hover:underline"
                    >
                      حذف
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Challenges */}
            <section className="platform-card space-y-4">
              <h2 className="font-heading text-base text-brand-primary m-0">التحديات ({data.challenges.length})</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(
                    {
                      action: "save-challenge",
                      title: challengeTitle,
                      challengeType,
                      metricType: challengeMetric,
                      targetCount: challengeTarget,
                      bonusPoints: challengeBonus,
                      status: "published",
                    },
                    "تم حفظ التحدي.",
                  ).then(() => setChallengeTitle(""));
                }}
                className="space-y-2.5"
              >
                <input type="text" required value={challengeTitle} onChange={(e) => setChallengeTitle(e.target.value)} placeholder="عنوان التحدي" className="team-input" />
                <div className="grid grid-cols-2 gap-2">
                  <select value={challengeType} onChange={(e) => setChallengeType(e.target.value)} className="team-input">
                    <option value="daily">تحدٍ يومي</option>
                    <option value="extended">تحدٍ ممتد</option>
                  </select>
                  <select value={challengeMetric} onChange={(e) => setChallengeMetric(e.target.value)} className="team-input">
                    <option value="tasks_count">عدد المهام الإجمالي</option>
                    <option value="daily_tasks">مهام اليوم</option>
                    <option value="streak_days">أيام متواصلة</option>
                    <option value="episodes_count">حلقات تعليمية</option>
                    <option value="quizzes_correct">أسئلة صحيحة</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" min={1} value={challengeTarget} onChange={(e) => setChallengeTarget(Number(e.target.value))} placeholder="الهدف" className="team-input" />
                  <input type="number" min={0} value={challengeBonus} onChange={(e) => setChallengeBonus(Number(e.target.value))} placeholder="المكافأة" className="team-input" />
                </div>
                <button type="submit" disabled={busy} className="team-button inline-flex items-center gap-1.5 text-xs">
                  <Plus size={14} /> إضافة تحدٍ
                </button>
              </form>
              <div className="divide-y divide-[#752026]/10 max-h-48 overflow-y-auto text-xs">
                {data.challenges.map((c) => (
                  <div key={c.id} className="py-2 flex justify-between">
                    <span><strong>{c.title}</strong> ({c.challengeType})</span>
                    <span className="text-[#752026] font-bold">+{c.bonusPoints}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Daily Quizzes */}
            <section className="platform-card space-y-4">
              <h2 className="font-heading text-base text-brand-primary m-0">الأسئلة اليومية ({data.quizzes.length})</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(
                    {
                      action: "save-quiz",
                      question: quizQ,
                      options: quizOpts.split("\n").map((s) => s.trim()).filter(Boolean),
                      correctIndex: quizCorrect,
                      explanation: quizExplain,
                      points: quizPoints,
                      status: "published",
                    },
                    "تم نشر السؤال اليومي.",
                  ).then(() => {
                    setQuizQ("");
                    setQuizExplain("");
                  });
                }}
                className="space-y-2.5"
              >
                <input type="text" required value={quizQ} onChange={(e) => setQuizQ(e.target.value)} placeholder="نص السؤال" className="team-input" />
                <textarea rows={3} value={quizOpts} onChange={(e) => setQuizOpts(e.target.value)} placeholder="الخيارات (كل خيار في سطر)" className="team-input" />
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" min={0} value={quizCorrect} onChange={(e) => setQuizCorrect(Number(e.target.value))} placeholder="فهرس الإجابة الصحيحة (يبدأ من 0)" className="team-input" />
                  <input type="number" min={0} value={quizPoints} onChange={(e) => setQuizPoints(Number(e.target.value))} placeholder="النقاط" className="team-input" />
                </div>
                <input type="text" value={quizExplain} onChange={(e) => setQuizExplain(e.target.value)} placeholder="التوضيح بعد الإجابة" className="team-input" />
                <button type="submit" disabled={busy} className="team-button inline-flex items-center gap-1.5 text-xs">
                  <Plus size={14} /> إضافة سؤال
                </button>
              </form>
            </section>

            {/* Personal Puzzles */}
            <section className="platform-card space-y-4">
              <h2 className="font-heading text-base text-brand-primary m-0">إدارة البازل الشخصي ({data.puzzles.length})</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(
                    { action: "save-puzzle", title: puzzleTitle, pieceCount: puzzlePieces, imageUrl: puzzleImg, isActive: true },
                    "تم حفظ البازل.",
                  ).then(() => {
                    setPuzzleTitle("");
                    setPuzzleImg("");
                  });
                }}
                className="space-y-2.5"
              >
                <input type="text" required value={puzzleTitle} onChange={(e) => setPuzzleTitle(e.target.value)} placeholder="عنوان البازل" className="team-input" />
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" min={4} max={36} value={puzzlePieces} onChange={(e) => setPuzzlePieces(Number(e.target.value))} placeholder="عدد القطع (4-36)" className="team-input" />
                  <input type="url" dir="ltr" value={puzzleImg} onChange={(e) => setPuzzleImg(e.target.value)} placeholder="رابط صورة البازل (اختياري)" className="team-input" />
                </div>
                <button type="submit" disabled={busy} className="team-button inline-flex items-center gap-1.5 text-xs">
                  <Plus size={14} /> إضافة بازل
                </button>
              </form>
              <div className="divide-y divide-[#752026]/10 text-xs">
                {data.puzzles.map((pz) => (
                  <div key={pz.id} className="py-2 flex justify-between">
                    <span><strong>{pz.title}</strong> ({pz.pieceCount} قطعة)</span>
                    <span>{pz.isActive ? "مفعّل" : "معطّل"}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Educational Series & Episodes */}
            <section className="platform-card space-y-4">
              <h2 className="font-heading text-base text-brand-primary m-0">السلاسل التعليمية ({data.series.length})</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(
                    { action: "save-series", title: seriesTitle, completionBonusPoints: seriesBonus, status: "published" },
                    "تم إنشاء السلسلة التعليمية.",
                  ).then(() => setSeriesTitle(""));
                }}
                className="flex gap-2"
              >
                <input type="text" required value={seriesTitle} onChange={(e) => setSeriesTitle(e.target.value)} placeholder="عنوان سلسلة جديدة" className="team-input" />
                <input type="number" min={0} value={seriesBonus} onChange={(e) => setSeriesBonus(Number(e.target.value))} className="team-input" style={{ width: "90px" }} />
                <button type="submit" disabled={busy} className="team-button text-xs shrink-0">إضافة</button>
              </form>
              {data.series.length > 0 && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(
                      { action: "save-episode", seriesId: epSeriesId || data.series[0].id, title: epTitle, mediaUrl: epUrl, points: 2 },
                      "تمت إضافة الحلقة.",
                    ).then(() => {
                      setEpTitle("");
                      setEpUrl("");
                    });
                  }}
                  className="space-y-2 border-t border-[#752026]/10 pt-3"
                >
                  <select value={epSeriesId || data.series[0].id} onChange={(e) => setEpSeriesId(e.target.value)} className="team-input">
                    {data.series.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                  </select>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" required value={epTitle} onChange={(e) => setEpTitle(e.target.value)} placeholder="عنوان الحلقة" className="team-input" />
                    <input type="url" dir="ltr" value={epUrl} onChange={(e) => setEpUrl(e.target.value)} placeholder="رابط الفيديو أو الصوت" className="team-input" />
                  </div>
                  <button type="submit" disabled={busy} className="team-button team-button-secondary text-xs">إضافة حلقة للسلسلة</button>
                </form>
              )}
            </section>

            {/* Announcements */}
            <section className="platform-card space-y-4">
              <h2 className="font-heading text-base text-brand-primary m-0">إعلانات البرنامج ({data.announcements.length})</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction({ action: "create-announcement", title: annTitle, body: annBody, isPublic: true }, "تم نشر الإعلان.").then(() => {
                    setAnnTitle("");
                    setAnnBody("");
                  });
                }}
                className="space-y-2.5"
              >
                <input type="text" required value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="عنوان الإعلان" className="team-input" />
                <textarea rows={2} value={annBody} onChange={(e) => setAnnBody(e.target.value)} placeholder="تفاصيل الإعلان" className="team-input" />
                <button type="submit" disabled={busy} className="team-button text-xs">نشر إعلان</button>
              </form>
            </section>
          </div>
        )}

        {/* COMPETITIONS TAB (Football + Community Projects) */}
        {tab === "competitions" && (
          <div className="space-y-6">
            <section className="platform-card space-y-4">
              <h2 className="font-heading text-base text-brand-primary m-0">البطولات الرياضية (كرة القدم وغيرها)</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction({ action: "save-tournament", title: tournTitle, division: tournDivision, format: "league", status: "open" }, "تم إنشاء البطولة.").then(() => setTournTitle(""));
                }}
                className="flex flex-wrap gap-2"
              >
                <input type="text" required value={tournTitle} onChange={(e) => setTournTitle(e.target.value)} placeholder="عنوان البطولة" className="team-input" style={{ maxWidth: "280px" }} />
                <select value={tournDivision} onChange={(e) => setTournDivision(e.target.value)} className="team-input" style={{ width: "160px" }}>
                  <option value="youth">قسم الشباب</option>
                  <option value="women">قسم الطالبات</option>
                  <option value="mixed">عام</option>
                </select>
                <button type="submit" disabled={busy} className="team-button text-xs">إنشاء بطولة</button>
              </form>

              {data.tournaments.map((t) => (
                <div key={t.id} className="rounded-xl border border-[#752026]/12 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <strong>{t.title}</strong>
                    <span className="text-xs platform-chip-muted">{t.teams.length} فريق • {t.matches.length} مباراة</span>
                  </div>
                  {t.matches.map((m) => (
                    <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 text-xs rounded-lg bg-[#F2E9E2]/40 p-2.5">
                      <span>
                        {m.roundLabel}: <strong>{m.homeTeamName || m.homeUniversity}</strong> ({m.homeScore ?? "-"}) × ({m.awayScore ?? "-"}) <strong>{m.awayTeamName || m.awayUniversity}</strong>
                      </span>
                      {m.status !== "approved" ? (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(
                              { action: "approve-match", matchId: m.id, homeScore: m.homeScore ?? 2, awayScore: m.awayScore ?? 1, winnerBonusPoints: m.winnerBonusPoints || 20 },
                              "تم اعتماد نتيجة المباراة ومنح نقاط الجامعة الفائزة.",
                            )
                          }
                          className="rounded-lg bg-emerald-700 px-2.5 py-1 text-white"
                        >
                          اعتماد النتيجة
                        </button>
                      ) : (
                        <span className="text-emerald-700 font-bold">معتمدة ✓</span>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </section>

            <section className="platform-card space-y-4">
              <h2 className="font-heading text-base text-brand-primary m-0">مشاريع تحدي الأثر المجتمعي ({data.communityProjects.length})</h2>
              {data.communityProjects.length === 0 ? (
                <p className="platform-muted text-sm">لا توجد مشاريع مقدمة بعد.</p>
              ) : (
                <div className="space-y-3">
                  {data.communityProjects.map((cp) => (
                    <div key={cp.id} className="rounded-xl border border-[#752026]/12 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1 max-w-xl">
                        <div className="text-xs text-[#752026] font-bold">جامعة {cp.university} • {cp.status}</div>
                        <div className="font-bold">{cp.title}</div>
                        <p className="text-xs text-gray-600 m-0">{cp.proposedSolution || cp.problemDescription}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(
                              { action: "review-community-project", projectId: cp.id, status: "approved", approvedPoints: cp.approvedPoints || 30, isPublic: true },
                              "تم اعتماد المشروع ونشره للجمهور ومنح نقاط الجامعة.",
                            )
                          }
                          className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          اعتماد ونشر (+{cp.approvedPoints || 30} نقطة)
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(
                              { action: "review-community-project", projectId: cp.id, status: "rejected", approvedPoints: 0, isPublic: false },
                              "تم رفض المشروع.",
                            )
                          }
                          className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          رفض
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* POINTS LEDGER & AUDITED REVERSALS TAB */}
        {tab === "points" && (
          <div className="space-y-6">
            <section className="platform-card space-y-4">
              <h2 className="font-heading text-base text-brand-primary m-0">تعديل نقاط موثّق (بسبب إلزامي وسجل تدقيق)</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(
                    {
                      action: "adjust-points",
                      scope: adjScope,
                      university: adjUni,
                      participantId: adjScope === "participant" ? adjParticipant : null,
                      points: adjPoints,
                      reason: adjReason,
                    },
                    "تم تسجيل التعديل الموثّق في سجل النقاط.",
                  ).then(() => setAdjReason(""));
                }}
                className="grid sm:grid-cols-4 gap-3 items-end"
              >
                <div>
                  <label className="block text-xs font-semibold mb-1">النطاق</label>
                  <select value={adjScope} onChange={(e) => setAdjScope(e.target.value as "university" | "participant")} className="team-input">
                    <option value="university">نقاط مباشرة للجامعة</option>
                    <option value="participant">نقاط لمشارك محدد</option>
                  </select>
                </div>
                {adjScope === "university" ? (
                  <div>
                    <label className="block text-xs font-semibold mb-1">الجامعة</label>
                    <input type="text" required value={adjUni} onChange={(e) => setAdjUni(e.target.value)} className="team-input" />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold mb-1">المشارك</label>
                    <select value={adjParticipant} onChange={(e) => setAdjParticipant(e.target.value)} className="team-input">
                      {data.participants.map((p) => (
                        <option key={p.id} value={p.id}>{p.fullName} ({p.university})</option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold mb-1">النقاط (+/-)</label>
                  <input type="number" required value={adjPoints} onChange={(e) => setAdjPoints(Number(e.target.value))} className="team-input" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">السبب الإلزامي</label>
                  <input type="text" required minLength={3} value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="مثال: مكافأة مبادرة جامعية" className="team-input" />
                </div>
                <div className="sm:col-span-4">
                  <button type="submit" disabled={busy} className="team-button text-xs">تسجيل التعديل في السجل</button>
                </div>
              </form>
            </section>

            <section className="platform-card space-y-3">
              <h2 className="font-heading text-base text-brand-primary m-0">سجل معاملات النقاط ({data.ledger.length})</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead>
                    <tr className="border-b border-[#752026]/15 text-gray-500">
                      <th className="py-2">التاريخ</th>
                      <th className="py-2">الجامعة / المشارك</th>
                      <th className="py-2">المصدر</th>
                      <th className="py-2">النقاط</th>
                      <th className="py-2">السبب</th>
                      <th className="py-2">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#752026]/10">
                    {data.ledger.map((row) => (
                      <tr key={row.id}>
                        <td className="py-2">{row.activityDate}</td>
                        <td className="py-2">
                          <strong>{row.university}</strong>
                          {row.participantName && <span className="text-gray-500"> — {row.participantName}</span>}
                        </td>
                        <td className="py-2">{row.sourceType} ({row.scope === "university" ? "جامعة" : "فردي"})</td>
                        <td className={`py-2 font-bold ${row.points >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                          {row.points >= 0 ? `+${row.points}` : row.points}
                        </td>
                        <td className="py-2">{row.reason}</td>
                        <td className="py-2">
                          {row.reversedAt || row.sourceType === "reversal" ? (
                            <span className="text-gray-400">معكوسة</span>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runAction(
                                  { action: "reverse-points", transactionId: row.id, reason: "عكس إداري لعملية غير صحيحة" },
                                  "تم عكس عملية النقاط وتسجيلها في سجل التدقيق.",
                                )
                              }
                              className="inline-flex items-center gap-1 text-red-700 hover:underline"
                            >
                              <RotateCcw size={12} /> عكس
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Download,
  Flame,
  HelpCircle,
  LayoutGrid,
  Loader2,
  Megaphone,
  PlayCircle,
  Share2,
  Sparkles,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import { Link } from '../lib/navigation';
import { useSession } from '../auth/useSession';
import { PageEmblem } from '../components/shared/PageIdentity';

interface ProgramRecord {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  description: string;
  bannerUrl: string;
  accentColor: string;
  status: string;
  startDate: string;
  endDate: string;
  timezone: string;
  isPublic: boolean;
  registrationOpen: boolean;
  submissionsOpen: boolean;
  rankingsVisible: boolean;
  features: Record<string, boolean>;
  config: {
    instructions?: string[];
    prizes?: string[];
    faq?: Array<{ q: string; a: string }>;
    streakMilestones?: Array<{ days: number; bonus: number; label: string }>;
  };
}

interface RankRow {
  rank: number;
  university: string;
  totalPoints: number;
  participantCount: number;
  completedTasks: number;
}

interface TaskCategory {
  id: string;
  slug: string;
  title: string;
  description: string;
}

interface TaskItem {
  id: string;
  categoryId: string | null;
  categoryTitle: string | null;
  title: string;
  description: string;
  points: number;
  isDaily: boolean;
  puzzleWeight: number;
}

interface ChallengeItem {
  id: string;
  challengeType: 'daily' | 'extended';
  title: string;
  description: string;
  metricType: string;
  targetCount: number;
  bonusPoints: number;
  current?: number;
  completed?: boolean;
}

interface QuizItem {
  id: string;
  category: string;
  question: string;
  options: string[];
  publishDate: string;
  points: number;
  maxAttempts: number;
  attemptsUsed?: number;
  answered?: boolean;
  solved?: boolean;
  selectedIndex?: number;
  correctIndex?: number;
  explanation?: string;
}

interface SeriesItem {
  id: string;
  title: string;
  description: string;
  completionBonusPoints: number;
  episodes: Array<{
    id: string;
    title: string;
    episodeOrder: number;
    mediaUrl: string;
    content: string;
    question: string;
    points: number;
  }>;
}

interface TournamentItem {
  id: string;
  title: string;
  division: string;
  format: string;
  status: string;
  teams: Array<{ id: string; university: string; teamName: string; representativeName: string; players: string[]; status: string }>;
  matches: Array<{
    id: string;
    roundLabel: string;
    homeTeamName: string | null;
    homeUniversity: string | null;
    awayTeamName: string | null;
    awayUniversity: string | null;
    matchAt: string | null;
    location: string;
    homeScore: number | null;
    awayScore: number | null;
    status: string;
  }>;
}

interface CommunityProjectItem {
  id: string;
  university: string;
  title: string;
  problemDescription: string;
  proposedSolution: string;
  objectives: string;
  approvedPoints: number;
  status: string;
}

interface ProgramPayload {
  program: ProgramRecord;
  season: { id: string; title: string };
  today: string;
  stats: {
    totalParticipants: number;
    activeParticipants: number;
    participatingUniversities: number;
    completedTasks: number;
    completedPuzzles: number;
    completedChallenges: number;
    totalPoints: number;
  };
  categories: TaskCategory[];
  tasks: TaskItem[];
  challenges: ChallengeItem[];
  quizzes: QuizItem[];
  series: SeriesItem[];
  announcements: Array<{ id: string; title: string; body: string; publishedAt: string }>;
  tournaments: TournamentItem[];
  communityProjects: CommunityProjectItem[];
  rankings: { today: RankRow[]; week: RankRow[]; season: RankRow[] } | null;
  universities: string[];
  authenticated: boolean;
  user: { userId: string; fullName: string; university: string; accountType: string; emailVerified: boolean } | null;
  participation: {
    participant: {
      id: string;
      university: string;
      totalPoints: number;
      completedTasksCount: number;
      completedPuzzlesCount: number;
      currentStreak: number;
      longestStreak: number;
      activeDays: number;
      sharePreferences: { showPoints: boolean; showRank: boolean; showPuzzles: boolean; showStreak: boolean };
    };
    universityRank: number | null;
    universityPoints: number;
    completedTaskIdsToday: string[];
    currentPuzzle: {
      sequenceNo: number;
      title: string;
      imageUrl: string;
      pieceCount: number;
      piecesUnlocked: number;
      completedAt: string | null;
    } | null;
    completedPuzzles: Array<{ id: string; title: string; sequenceNo: number; completedAt: string }>;
    challenges: ChallengeItem[];
    quizzes: QuizItem[];
    completedEpisodeIds: string[];
    recentActivity: Array<{ id: string; sourceType: string; points: number; reason: string; activityDate: string }>;
  } | null;
}

const SOURCE_LABELS: Record<string, string> = {
  task: 'مهمة يومية',
  challenge: 'تحدٍ مكتمل',
  quiz: 'سؤال يومي',
  episode: 'حلقة تعليمية',
  series: 'إتمام سلسلة',
  streak: 'مكافأة استمرارية',
  admin_adjustment: 'تعديل إداري',
  reversal: 'تصحيح نقاط',
};

const STATUS_LABELS: Record<string, string> = {
  active: 'متاح الآن',
  coming_soon: 'قريبًا',
  completed: 'مكتمل',
  archived: 'مؤرشف',
  draft: 'مسودة',
  hidden: 'مخفي',
};

function PuzzleBoard({
  puzzle,
}: {
  puzzle: NonNullable<NonNullable<ProgramPayload['participation']>['currentPuzzle']>;
}) {
  const cols = Math.max(2, Math.ceil(Math.sqrt(puzzle.pieceCount)));
  const tiles = Array.from({ length: puzzle.pieceCount }, (_, idx) => idx < puzzle.piecesUnlocked);
  const pct = Math.min(100, Math.round((puzzle.piecesUnlocked / Math.max(1, puzzle.pieceCount)) * 100));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm">
        <span className="font-bold text-[#752026]">
          البازل #{puzzle.sequenceNo}: {puzzle.title}
        </span>
        <span className="text-xs font-semibold rounded-full bg-[#D6AD63]/20 text-[#752026] px-2.5 py-0.5">
          {puzzle.piecesUnlocked} / {puzzle.pieceCount} قطعة ({pct}%)
        </span>
      </div>
      <div
        className="relative overflow-hidden rounded-2xl border border-[#752026]/15 bg-gradient-to-br from-[#752026] via-[#5c171d] to-[#350E15] aspect-[16/10] max-w-md mx-auto"
        style={
          puzzle.imageUrl
            ? { backgroundImage: `url(${puzzle.imageUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
            : undefined
        }
      >
        {!puzzle.imageUrl && (
          <svg viewBox="0 0 320 200" className="absolute inset-0 w-full h-full opacity-35" aria-hidden="true">
            <defs>
              <pattern id="sahwa-geo" width="40" height="40" patternUnits="userSpaceOnUse">
                <polygon points="20,2 38,20 20,38 2,20" fill="none" stroke="#D6AD63" strokeWidth="1.2" />
                <circle cx="20" cy="20" r="4" fill="#D6AD63" />
              </pattern>
            </defs>
            <rect width="320" height="200" fill="url(#sahwa-geo)" />
          </svg>
        )}
        <div
          className="relative z-10 grid w-full h-full"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {tiles.map((unlocked, i) => (
            <div
              key={i}
              className={`border border-[#F2E9E2]/15 flex items-center justify-center transition-all duration-300 ${
                unlocked
                  ? 'bg-transparent text-[#F4D99F]'
                  : 'bg-[#F2E9E2]/92 text-[#752026]/30 backdrop-blur-[1px]'
              }`}
              aria-label={unlocked ? `قطعة ${i + 1} مفتوحة` : `قطعة ${i + 1} مغلقة`}
            >
              {unlocked ? <Sparkles size={14} className="opacity-70" /> : <span className="text-xs font-bold">{i + 1}</span>}
            </div>
          ))}
        </div>
      </div>
      <p className="text-xs text-gray-500 text-center">كل مهمة يومية منجزة تكشف قطعة جديدة من البازل الشخصي.</p>
    </div>
  );
}

export default function RamadanProgram({ slug = 'ramadan' }: { slug?: string }) {
  const { status: sessionStatus } = useSession();
  const [data, setData] = useState<ProgramPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [activeTab, setActiveTab] = useState<'home' | 'tasks' | 'race' | 'achievements'>('home');
  const [rankPeriod, setRankPeriod] = useState<'today' | 'week' | 'season'>('season');
  const [joinUniversity, setJoinUniversity] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Team & Community project optional forms
  const [teamName, setTeamName] = useState('');
  const [teamPlayers, setTeamPlayers] = useState('');
  const [selectedTournament, setSelectedTournament] = useState('');
  const [projTitle, setProjTitle] = useState('');
  const [projProblem, setProjProblem] = useState('');
  const [projSolution, setProjSolution] = useState('');
  const [projObjectives, setProjObjectives] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/programs/${encodeURIComponent(slug)}`, {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || 'تعذر تحميل بيانات البرنامج.');
      setData(json);
      setJoinUniversity((prev) => prev || json.user?.university || json.universities?.[0] || '');
      if (json.tournaments?.length && !selectedTournament) {
        setSelectedTournament(json.tournaments[0].id);
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  }, [slug, selectedTournament]);

  useEffect(() => {
    void load();
  }, [load, sessionStatus]);

  async function postAction(payload: Record<string, unknown>, idKey: string) {
    setBusyId(idKey);
    setNotice('');
    setError('');
    try {
      const res = await fetch(`/api/programs/${encodeURIComponent(slug)}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const out = await res.json().catch(() => null);
      if (!res.ok) throw new Error(out?.error || 'تعذر تنفيذ الإجراء.');
      await load();
      return out;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال.');
      return null;
    } finally {
      setBusyId(null);
    }
  }

  async function handleJoin(e: FormEvent) {
    e.preventDefault();
    const out = await postAction({ action: 'join', university: joinUniversity }, 'join');
    if (out) setNotice('أهلًا بك في البرنامج! يمكنك الآن إنجاز مهامك اليومية ورفع رصيد جامعتك.');
  }

  async function handleCompleteTask(taskId: string) {
    const out = await postAction({ action: 'complete-task', taskId }, taskId);
    if (!out) return;
    if (out.alreadyCompleted) {
      setNotice('تم تسجيل هذه المهمة مسبقًا اليوم.');
    } else {
      const extras: string[] = [];
      if (out.puzzlesCompleted?.length) extras.push('أكملت بازل جديدًا!');
      if (out.challengesCompleted?.length) extras.push(`أكملت تحديًا (+${out.challengesCompleted.reduce((s: number, c: { bonusPoints: number }) => s + c.bonusPoints, 0)} نقطة)`);
      setNotice(`أحسنت! أُضيفت ${out.pointsAwarded} نقطة لرصيدك ولرصيد جامعتك. ${extras.join(' ')}`);
    }
  }

  async function handleQuizAnswer(quizId: string, selectedIndex: number) {
    const out = await postAction({ action: 'submit-quiz', quizId, selectedIndex }, `quiz-${quizId}`);
    if (!out) return;
    setNotice(out.isCorrect ? `إجابة صحيحة! حصلت على +${out.pointsAwarded} نقطة.` : 'إجابة غير صحيحة — راجع التوضيح أسفل السؤال.');
  }

  async function handleCompleteEpisode(episodeId: string) {
    const out = await postAction({ action: 'complete-episode', episodeId }, `ep-${episodeId}`);
    if (!out) return;
    if (out.seriesBonusAwarded) {
      setNotice(`مبارك! أنهيت السلسلة بالكامل وحصلت على مكافأة +${out.seriesBonusAwarded} نقطة.`);
    } else if (!out.alreadyCompleted) {
      setNotice(`تم إتمام الحلقة (+${out.pointsAwarded} نقطة).`);
    }
  }

  async function handleShare(customText?: string) {
    const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
    const title = data?.program.name || 'برنامج صحوة الرمضاني';
    const text = customText || `${title} — شارك وارفع رصيد جامعتك في سباق جامعات تركيا مع صحوة!`;
    try {
      if (navigator.share) {
        await navigator.share({ title, text, url: shareUrl });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${text}\n${shareUrl}`);
        setNotice('تم نسخ رابط المشاركة إلى الحافظة.');
      }
    } catch {
      /* user cancelled share */
    }
  }

  function downloadShareCard() {
    if (!data?.participation || !data.user) return;
    const p = data.participation.participant;
    const prefs = p.sharePreferences;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
    grad.addColorStop(0, '#752026');
    grad.addColorStop(1, '#350E15');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1080);

    ctx.strokeStyle = '#D6AD63';
    ctx.lineWidth = 6;
    ctx.strokeRect(48, 48, 984, 984);

    ctx.fillStyle = '#D6AD63';
    ctx.textAlign = 'center';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(data.program.name, 540, 180);

    ctx.fillStyle = '#F2E9E2';
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText(data.user.fullName, 540, 300);

    ctx.fillStyle = '#F4D99F';
    ctx.font = '36px sans-serif';
    ctx.fillText(`جامعة ${p.university}`, 540, 370);

    const lines: string[] = [];
    if (prefs.showPoints) lines.push(`إجمالي النقاط: ${p.totalPoints}`);
    if (prefs.showRank && data.participation.universityRank) lines.push(`ترتيب الجامعة: #${data.participation.universityRank}`);
    if (prefs.showPuzzles) lines.push(`البازل المكتملة: ${p.completedPuzzlesCount}`);
    if (prefs.showStreak) lines.push(`أطول سلسلة التزام: ${p.longestStreak} أيام`);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 44px sans-serif';
    lines.forEach((line, idx) => {
      ctx.fillText(line, 540, 500 + idx * 85);
    });

    ctx.fillStyle = '#D6AD63';
    ctx.font = '30px sans-serif';
    ctx.fillText('sahwa.world/ramadan', 540, 960);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `sahwa-${data.program.slug}-achievement.png`;
    a.click();
    setNotice('تم تنزيل بطاقة الإنجاز بنجاح.');
  }

  const tasksByCategory = useMemo(() => {
    if (!data) return [];
    return data.categories
      .map((cat) => ({
        category: cat,
        items: data.tasks.filter((t) => t.categoryId === cat.id),
      }))
      .filter((g) => g.items.length > 0);
  }, [data]);

  if (loading) {
    return (
      <main className="app-shell sahwa-page-surface pt-28 pb-16">
        <div className="page-container text-center py-20 text-gray-500">
          <Loader2 className="mx-auto animate-spin text-[#752026] mb-3" size={32} />
          <p>جارٍ تحميل البرنامج…</p>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="app-shell sahwa-page-surface pt-28 pb-16">
        <div className="page-container max-w-xl mx-auto">
          <div className="section-card p-8 text-center space-y-4">
            <h1 className="text-xl font-bold text-[#752026]">البرنامج غير متاح حاليًا</h1>
            <p className="text-sm text-gray-600">{error || 'تعذر العثور على البرنامج المطلوب.'}</p>
            <Link to="/" className="tap-target inline-flex items-center rounded-xl bg-[#752026] px-5 py-2.5 text-sm text-[#F2E9E2]">
              العودة للرئيسية
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const { program, stats, rankings, participation } = data;
  const activeRankRows = rankings ? rankings[rankPeriod] : [];
  const completedIds = new Set(participation?.completedTaskIdsToday || []);
  const dailyTotal = data.tasks.length;
  const dailyDone = data.tasks.filter((t) => completedIds.has(t.id)).length;
  const dailyPct = dailyTotal ? Math.round((dailyDone / dailyTotal) * 100) : 0;

  return (
    <main className="app-shell sahwa-page-surface pt-24 sm:pt-28 pb-16">
      <PageEmblem />
      <div className="page-container relative z-10 max-w-5xl mx-auto space-y-6">
        {/* Hero Banner */}
        <section className="rounded-3xl bg-gradient-to-l from-[#752026] via-[#5B171E] to-[#350E15] text-[#F2E9E2] p-6 sm:p-9 shadow-xl border border-[#D6AD63]/30">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D6AD63]/20 text-[#F4D99F] px-3 py-1 text-xs font-semibold">
                  <Sparkles size={14} /> {STATUS_LABELS[program.status] || program.status}
                </span>
                {(program.startDate || program.endDate) && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 text-[#F2E9E2]/90 px-3 py-1 text-xs">
                    <Calendar size={13} />
                    {program.startDate || 'مفتوح'} {program.endDate ? `— ${program.endDate}` : ''}
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-4xl font-bold leading-tight text-[#F2E9E2]">{program.name}</h1>
              {program.subtitle && <p className="text-sm sm:text-base text-[#F4D99F] font-medium">{program.subtitle}</p>}
              {program.description && <p className="text-sm text-[#F2E9E2]/85 leading-relaxed">{program.description}</p>}
            </div>

            <div className="flex flex-col gap-2.5 shrink-0 min-w-[210px]">
              {!data.authenticated ? (
                <>
                  {program.registrationOpen && program.status === 'active' && (
                    <Link
                      to={`/register?next=${encodeURIComponent(slug === 'ramadan' ? '/ramadan' : `/programs/${slug}`)}`}
                      className="tap-target text-center rounded-xl bg-[#D6AD63] px-5 py-3 text-sm font-bold text-[#350E15] hover:bg-[#e5c17d] transition-colors"
                    >
                      إنشاء حساب والمشاركة الآن
                    </Link>
                  )}
                  <Link
                    to={`/login?next=${encodeURIComponent(slug === 'ramadan' ? '/ramadan' : `/programs/${slug}`)}`}
                    className="tap-target text-center rounded-xl border border-[#F2E9E2]/30 bg-white/10 px-5 py-2.5 text-sm font-medium text-[#F2E9E2] hover:bg-white/20"
                  >
                    لدي حساب — تسجيل الدخول
                  </Link>
                </>
              ) : !participation ? (
                <form onSubmit={handleJoin} className="rounded-2xl bg-white/10 p-3.5 space-y-2.5 border border-white/15">
                  <label className="block text-xs font-semibold text-[#F4D99F]">اختر جامعتك للانضمام</label>
                  <select
                    value={joinUniversity}
                    onChange={(e) => setJoinUniversity(e.target.value)}
                    className="w-full rounded-lg bg-white px-3 py-2 text-sm text-[#350E15]"
                  >
                    {data.user?.university && !data.universities.includes(data.user.university) && (
                      <option value={data.user.university}>{data.user.university}</option>
                    )}
                    {data.universities.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={busyId === 'join' || !program.registrationOpen}
                    className="tap-target w-full rounded-xl bg-[#D6AD63] px-4 py-2.5 text-sm font-bold text-[#350E15] hover:bg-[#e5c17d] disabled:opacity-60"
                  >
                    {busyId === 'join' ? 'جارٍ الانضمام…' : 'انضم إلى البرنامج'}
                  </button>
                </form>
              ) : (
                <div className="rounded-2xl bg-white/10 p-4 border border-white/15 space-y-1 text-center">
                  <div className="text-xs text-[#F4D99F]">رصيدك الحالي</div>
                  <div className="text-3xl font-extrabold text-white">{participation.participant.totalPoints}</div>
                  <div className="text-xs text-[#F2E9E2]/80">
                    {participation.participant.university}
                    {participation.universityRank ? ` • المركز #${participation.universityRank}` : ''}
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() => void handleShare()}
                className="tap-target inline-flex items-center justify-center gap-2 rounded-xl border border-[#F2E9E2]/25 px-4 py-2 text-xs font-medium text-[#F2E9E2]/90 hover:bg-white/10"
              >
                <Share2 size={14} /> مشاركة البرنامج
              </button>
            </div>
          </div>
        </section>

        {notice && <p role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900">{notice}</p>}
        {error && <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800">{error}</p>}

        {/* Live Aggregate Stats (strictly from real DB) */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3" aria-label="إحصائيات البرنامج">
          <div className="section-card p-4 text-center">
            <Users size={18} className="mx-auto text-[#752026] mb-1" />
            <div className="text-2xl font-bold text-[#752026]">{stats.totalParticipants}</div>
            <div className="text-xs text-gray-500">طالب مشارك</div>
          </div>
          <div className="section-card p-4 text-center">
            <Trophy size={18} className="mx-auto text-[#D6AD63] mb-1" />
            <div className="text-2xl font-bold text-[#752026]">{stats.participatingUniversities}</div>
            <div className="text-xs text-gray-500">جامعة مشاركة</div>
          </div>
          <div className="section-card p-4 text-center">
            <CheckCircle2 size={18} className="mx-auto text-emerald-600 mb-1" />
            <div className="text-2xl font-bold text-[#752026]">{stats.completedTasks}</div>
            <div className="text-xs text-gray-500">مهمة منجزة</div>
          </div>
          <div className="section-card p-4 text-center">
            <Sparkles size={18} className="mx-auto text-[#752026] mb-1" />
            <div className="text-2xl font-bold text-[#752026]">{stats.totalPoints}</div>
            <div className="text-xs text-gray-500">إجمالي النقاط</div>
          </div>
        </section>

        {/* AUTHENTICATED PARTICIPANT DASHBOARD */}
        {participation ? (
          <div className="space-y-6">
            {/* Minimal Mobile-First Navigation Tabs */}
            <nav className="grid grid-cols-4 gap-2 rounded-2xl bg-white p-1.5 border border-[#752026]/12 shadow-sm" aria-label="أقسام البرنامج">
              {[
                { id: 'home', label: 'الرئيسية', icon: LayoutGrid },
                { id: 'tasks', label: 'المهام والتحديات', icon: Target },
                { id: 'race', label: 'سباق الجامعات', icon: Trophy },
                { id: 'achievements', label: 'إنجازاتي', icon: Award },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as typeof activeTab)}
                    className={`tap-target flex flex-col sm:flex-row items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:text-sm font-semibold transition-colors ${
                      active ? 'bg-[#752026] text-[#F2E9E2]' : 'text-[#350E15] hover:bg-[#752026]/5'
                    }`}
                  >
                    <Icon size={16} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* TAB 1: HOME */}
            {activeTab === 'home' && (
              <div className="grid lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                  {/* Daily progress & streak */}
                  <section className="section-card p-5 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-bold text-[#752026]">أهلًا {data.user?.fullName}</h2>
                        <p className="text-xs text-gray-500">
                          جامعة {participation.participant.university}
                          {participation.universityRank ? ` • الترتيب الحالي: #${participation.universityRank}` : ''}
                        </p>
                      </div>
                      <div className="inline-flex items-center gap-2 rounded-full bg-amber-50 border border-amber-200 px-3.5 py-1.5 text-sm font-bold text-amber-800">
                        <Flame size={16} className="text-amber-600" />
                        سلسلة {participation.participant.currentStreak} أيام
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-medium text-[#350E15]">
                        <span>إنجاز مهام اليوم</span>
                        <span>{dailyDone} / {dailyTotal} ({dailyPct}%)</span>
                      </div>
                      <div className="h-3 rounded-full bg-[#F2E9E2] overflow-hidden">
                        <div className="h-full rounded-full bg-[#752026] transition-all" style={{ width: `${dailyPct}%` }} />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setActiveTab('tasks')}
                        className="tap-target rounded-xl bg-[#752026] px-4 py-2 text-xs font-semibold text-[#F2E9E2] hover:bg-[#350E15]"
                      >
                        أنجز مهام اليوم الآن
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('race')}
                        className="tap-target rounded-xl border border-[#752026]/20 px-4 py-2 text-xs font-semibold text-[#752026] hover:bg-[#752026]/5"
                      >
                        متابعة سباق الجامعات
                      </button>
                    </div>
                  </section>

                  {/* Personal Puzzle */}
                  {program.features?.puzzles !== false && participation.currentPuzzle && (
                    <section className="section-card p-5 sm:p-6">
                      <PuzzleBoard puzzle={participation.currentPuzzle} />
                    </section>
                  )}

                  {/* Quick Daily Quiz if unanswered */}
                  {program.features?.quizzes !== false && participation.quizzes.length > 0 && (
                    <section className="section-card p-5 sm:p-6 space-y-3">
                      <h3 className="text-base font-bold text-[#752026] flex items-center gap-2">
                        <HelpCircle size={18} /> السؤال اليومي
                      </h3>
                      {participation.quizzes.slice(0, 1).map((q) => (
                        <div key={q.id} className="space-y-3">
                          <div className="flex items-center justify-between text-xs text-gray-500">
                            <span>{q.category}</span>
                            <span className="font-semibold text-[#752026]">+{q.points} نقطة</span>
                          </div>
                          <p className="font-semibold text-[#350E15]">{q.question}</p>
                          <div className="grid sm:grid-cols-2 gap-2">
                            {q.options.map((opt, idx) => {
                              const picked = q.answered && q.selectedIndex === idx;
                              const isRight = q.answered && q.correctIndex === idx;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  disabled={Boolean(q.answered && (q.solved || (q.attemptsUsed || 0) >= q.maxAttempts)) || busyId === `quiz-${q.id}`}
                                  onClick={() => void handleQuizAnswer(q.id, idx)}
                                  className={`tap-target text-right rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                                    isRight
                                      ? 'border-emerald-500 bg-emerald-50 text-emerald-900 font-bold'
                                      : picked
                                        ? 'border-red-400 bg-red-50 text-red-900'
                                        : 'border-[#752026]/15 bg-white hover:bg-[#F2E9E2]/60 text-[#350E15]'
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          {q.answered && q.explanation && (
                            <p className="rounded-xl bg-[#F2E9E2]/70 p-3 text-xs text-[#350E15] leading-relaxed">
                              <strong>التوضيح:</strong> {q.explanation}
                            </p>
                          )}
                        </div>
                      ))}
                    </section>
                  )}
                </div>

                {/* Sidebar: Active Challenges & Announcements */}
                <div className="space-y-6">
                  {program.features?.challenges !== false && participation.challenges.length > 0 && (
                    <section className="section-card p-5 space-y-3">
                      <h3 className="text-base font-bold text-[#752026] flex items-center gap-2">
                        <Target size={18} /> التحديات النشطة
                      </h3>
                      <div className="space-y-3">
                        {participation.challenges.slice(0, 4).map((ch) => {
                          const p = Math.min(100, Math.round(((ch.current || 0) / Math.max(1, ch.targetCount)) * 100));
                          return (
                            <div key={ch.id} className="rounded-xl border border-[#752026]/10 p-3 space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-bold text-[#350E15]">{ch.title}</span>
                                <span className={ch.completed ? 'text-emerald-700 font-bold' : 'text-[#752026] font-semibold'}>
                                  {ch.completed ? 'مكتمل ✓' : `+${ch.bonusPoints}`}
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-[#F2E9E2] overflow-hidden">
                                <div className={`h-full rounded-full ${ch.completed ? 'bg-emerald-600' : 'bg-[#D6AD63]'}`} style={{ width: `${p}%` }} />
                              </div>
                              <div className="text-[11px] text-gray-500">{ch.current || 0} / {ch.targetCount}</div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {data.announcements.length > 0 && (
                    <section className="section-card p-5 space-y-3">
                      <h3 className="text-base font-bold text-[#752026] flex items-center gap-2">
                        <Megaphone size={18} /> إعلانات البرنامج
                      </h3>
                      <div className="space-y-3">
                        {data.announcements.slice(0, 4).map((a) => (
                          <div key={a.id} className="rounded-xl bg-[#F2E9E2]/60 p-3 space-y-1">
                            <div className="text-sm font-bold text-[#752026]">{a.title}</div>
                            {a.body && <p className="text-xs text-[#350E15]/80 leading-relaxed">{a.body}</p>}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: TASKS, CHALLENGES, QUIZZES & EDUCATIONAL SERIES */}
            {activeTab === 'tasks' && (
              <div className="space-y-6">
                {/* Daily Tasks by 4 Categories */}
                {tasksByCategory.length === 0 ? (
                  <div className="section-card p-8 text-center text-sm text-gray-500">
                    لا توجد مهام منشورة حاليًا. ستظهر المهام اليومية فور إضافتها من إدارة البرنامج.
                  </div>
                ) : (
                  <div className="grid md:grid-cols-2 gap-5">
                    {tasksByCategory.map(({ category, items }) => (
                      <section key={category.id} className="section-card p-5 space-y-3">
                        <div>
                          <h2 className="text-base font-bold text-[#752026]">{category.title}</h2>
                          {category.description && <p className="text-xs text-gray-500">{category.description}</p>}
                        </div>
                        <div className="space-y-2.5">
                          {items.map((task) => {
                            const done = completedIds.has(task.id);
                            return (
                              <div
                                key={task.id}
                                className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                                  done ? 'border-emerald-200 bg-emerald-50/70' : 'border-[#752026]/12 bg-white'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-sm font-semibold text-[#350E15]">{task.title}</div>
                                  {task.description && <p className="text-xs text-gray-500 mt-0.5">{task.description}</p>}
                                  <span className="inline-block mt-1 text-[11px] font-semibold text-[#752026]">
                                    +{task.points} {task.points === 1 ? 'نقطة' : 'نقاط'} • {task.isDaily ? 'يومية' : 'مرة واحدة'}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  disabled={done || !program.submissionsOpen || busyId === task.id}
                                  onClick={() => void handleCompleteTask(task.id)}
                                  className={`tap-target shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                                    done
                                      ? 'bg-emerald-600 text-white cursor-default'
                                      : 'bg-[#752026] text-[#F2E9E2] hover:bg-[#350E15] disabled:opacity-50'
                                  }`}
                                >
                                  {busyId === task.id ? (
                                    <Loader2 size={14} className="animate-spin" />
                                  ) : done ? (
                                    <>
                                      <Check size={14} /> أُنجزت
                                    </>
                                  ) : (
                                    'إنجاز'
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                  </div>
                )}

                {/* Educational Series */}
                {program.features?.series !== false && data.series.length > 0 && (
                  <section className="section-card p-6 space-y-4">
                    <h2 className="text-lg font-bold text-[#752026] flex items-center gap-2">
                      <BookOpen size={20} /> السلاسل التعليمية
                    </h2>
                    <div className="grid md:grid-cols-2 gap-4">
                      {data.series.map((s) => {
                        const doneSet = new Set(participation.completedEpisodeIds);
                        const doneCount = s.episodes.filter((e) => doneSet.has(e.id)).length;
                        return (
                          <div key={s.id} className="rounded-2xl border border-[#752026]/12 bg-[#F2E9E2]/35 p-4 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h3 className="font-bold text-[#752026]">{s.title}</h3>
                                {s.description && <p className="text-xs text-gray-600 mt-0.5">{s.description}</p>}
                              </div>
                              <span className="shrink-0 text-xs rounded-full bg-[#D6AD63]/25 text-[#752026] px-2.5 py-0.5 font-semibold">
                                {doneCount}/{s.episodes.length}
                              </span>
                            </div>
                            <div className="space-y-2">
                              {s.episodes.map((ep) => {
                                const epDone = doneSet.has(ep.id);
                                return (
                                  <div key={ep.id} className="rounded-xl bg-white p-3 border border-[#752026]/10 flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                      <div className="text-sm font-semibold text-[#350E15] flex items-center gap-1.5">
                                        <PlayCircle size={15} className="text-[#752026] shrink-0" />
                                        <span className="truncate">{ep.episodeOrder}. {ep.title}</span>
                                      </div>
                                      {ep.mediaUrl && (
                                        <a href={ep.mediaUrl} target="_blank" rel="noreferrer" className="text-xs text-[#752026] underline">
                                          مشاهدة / استماع للحلقة
                                        </a>
                                      )}
                                      {ep.content && <p className="text-xs text-gray-600 mt-1">{ep.content}</p>}
                                    </div>
                                    <button
                                      type="button"
                                      disabled={epDone || busyId === `ep-${ep.id}`}
                                      onClick={() => void handleCompleteEpisode(ep.id)}
                                      className={`tap-target shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold ${
                                        epDone ? 'bg-emerald-600 text-white' : 'bg-[#752026] text-[#F2E9E2] hover:bg-[#350E15]'
                                      }`}
                                    >
                                      {epDone ? 'مكتملة ✓' : `إتمام (+${ep.points})`}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                            {s.completionBonusPoints > 0 && (
                              <p className="text-[11px] text-[#752026] font-medium">
                                مكافأة إتمام جميع حلقات السلسلة: +{s.completionBonusPoints} نقطة إضافية
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* TAB 3: UNIVERSITY RACE + OPTIONAL FOOTBALL & COMMUNITY PROJECTS */}
            {activeTab === 'race' && (
              <div className="space-y-6">
                {rankings && (
                  <section className="section-card p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-lg font-bold text-[#752026] flex items-center gap-2">
                        <Trophy size={20} className="text-[#D6AD63]" /> ترتيب الجامعات
                      </h2>
                      <div className="flex gap-1.5 rounded-xl bg-[#F2E9E2] p-1">
                        {[
                          { id: 'today', label: 'اليوم' },
                          { id: 'week', label: 'هذا الأسبوع' },
                          { id: 'season', label: 'الموسم كاملًا' },
                        ].map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setRankPeriod(p.id as typeof rankPeriod)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                              rankPeriod === p.id ? 'bg-[#752026] text-[#F2E9E2]' : 'text-[#350E15]'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {activeRankRows.length === 0 ? (
                      <p className="text-sm text-gray-500 text-center py-6">لا توجد نقاط مسجلة في هذه الفترة بعد.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {activeRankRows.map((row) => {
                          const mine = row.university === participation.participant.university;
                          return (
                            <div
                              key={row.university}
                              className={`flex items-center justify-between gap-4 rounded-xl border p-3.5 ${
                                mine ? 'border-[#752026] bg-[#752026]/5' : 'border-[#752026]/10 bg-white'
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <span
                                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                                    row.rank === 1
                                      ? 'bg-[#D6AD63] text-[#350E15]'
                                      : row.rank === 2
                                        ? 'bg-gray-200 text-gray-800'
                                        : row.rank === 3
                                          ? 'bg-amber-700/20 text-amber-900'
                                          : 'bg-[#F2E9E2] text-[#752026]'
                                  }`}
                                >
                                  {row.rank}
                                </span>
                                <div>
                                  <div className="font-bold text-[#350E15]">
                                    جامعة {row.university} {mine && <span className="text-xs text-[#752026]">(جامعتك)</span>}
                                  </div>
                                  <div className="text-xs text-gray-500">
                                    {row.participantCount} مشارك • {row.completedTasks} مهمة منجزة
                                  </div>
                                </div>
                              </div>
                              <div className="text-left">
                                <div className="text-lg font-extrabold text-[#752026]">{row.totalPoints}</div>
                                <div className="text-[11px] text-gray-500">نقطة</div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* Optional Football Tournament */}
                {program.features?.football && data.tournaments.length > 0 && (
                  <section className="section-card p-6 space-y-4">
                    <h2 className="text-lg font-bold text-[#752026]">بطولة كرة القدم الرمضانية</h2>
                    {data.tournaments.map((t) => (
                      <div key={t.id} className="space-y-3 border-t border-[#752026]/10 pt-3 first:border-0 first:pt-0">
                        <div className="flex items-center justify-between">
                          <h3 className="font-bold text-[#350E15]">{t.title}</h3>
                          <span className="text-xs rounded-full bg-[#F2E9E2] text-[#752026] px-2.5 py-0.5">{t.teams.length} فريق</span>
                        </div>
                        {t.matches.length > 0 && (
                          <div className="grid sm:grid-cols-2 gap-2.5">
                            {t.matches.map((m) => (
                              <div key={m.id} className="rounded-xl border border-[#752026]/10 bg-white p-3 text-xs space-y-1">
                                <div className="flex justify-between text-gray-500">
                                  <span>{m.roundLabel}</span>
                                  <span>{m.location || 'يُحدد لاحقًا'}</span>
                                </div>
                                <div className="flex items-center justify-between font-bold text-sm text-[#350E15]">
                                  <span>{m.homeTeamName || m.homeUniversity || 'فريق 1'}</span>
                                  <span className="rounded-lg bg-[#F2E9E2] px-2.5 py-0.5 text-[#752026]">
                                    {m.homeScore !== null && m.awayScore !== null ? `${m.homeScore} - ${m.awayScore}` : 'VS'}
                                  </span>
                                  <span>{m.awayTeamName || m.awayUniversity || 'فريق 2'}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const out = await postAction(
                          {
                            action: 'register-team',
                            tournamentId: selectedTournament || data.tournaments[0].id,
                            teamName,
                            players: teamPlayers.split('\n').map((s) => s.trim()).filter(Boolean),
                          },
                          'reg-team',
                        );
                        if (out) {
                          setTeamName('');
                          setTeamPlayers('');
                          setNotice('تم تسجيل فريق جامعتك بنجاح بانتظار اعتماد الإدارة.');
                        }
                      }}
                      className="rounded-xl bg-[#F2E9E2]/50 p-4 space-y-2.5"
                    >
                      <div className="text-xs font-bold text-[#752026]">تسجيل فريق لجامعة {participation.participant.university}</div>
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        <input type="text" required value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="اسم الفريق" className="login-input" />
                        <textarea rows={2} value={teamPlayers} onChange={(e) => setTeamPlayers(e.target.value)} placeholder="أسماء اللاعبين (كل اسم في سطر)" className="login-input" />
                      </div>
                      <button type="submit" disabled={busyId === 'reg-team'} className="tap-target rounded-xl bg-[#752026] px-4 py-2 text-xs font-bold text-[#F2E9E2]">
                        تسجيل الفريق
                      </button>
                    </form>
                  </section>
                )}

                {/* Optional Community Impact Challenge */}
                {program.features?.communityProjects && (
                  <section className="section-card p-6 space-y-4">
                    <h2 className="text-lg font-bold text-[#752026]">تحدي الأثر المجتمعي للجامعات</h2>
                    {data.communityProjects.length > 0 && (
                      <div className="grid sm:grid-cols-2 gap-3">
                        {data.communityProjects.map((cp) => (
                          <div key={cp.id} className="rounded-xl border border-[#752026]/12 bg-white p-4 space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-[#752026]">جامعة {cp.university}</span>
                              {cp.approvedPoints > 0 && <span className="rounded-full bg-emerald-50 text-emerald-800 px-2 py-0.5 font-bold">+{cp.approvedPoints} نقطة</span>}
                            </div>
                            <h3 className="font-bold text-[#350E15]">{cp.title}</h3>
                            {cp.problemDescription && <p className="text-xs text-gray-600">{cp.problemDescription}</p>}
                            {cp.proposedSolution && <p className="text-xs text-[#350E15]/85"><strong>الحل:</strong> {cp.proposedSolution}</p>}
                          </div>
                        ))}
                      </div>
                    )}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const out = await postAction(
                          {
                            action: 'submit-community-project',
                            title: projTitle,
                            problemDescription: projProblem,
                            proposedSolution: projSolution,
                            objectives: projObjectives,
                          },
                          'submit-proj',
                        );
                        if (out) {
                          setProjTitle('');
                          setProjProblem('');
                          setProjSolution('');
                          setProjObjectives('');
                          setNotice('تم إرسال مشروع جامعتك المجتمعي للمراجعة الإدارية.');
                        }
                      }}
                      className="rounded-xl bg-[#F2E9E2]/50 p-4 space-y-2.5"
                    >
                      <div className="text-xs font-bold text-[#752026]">تقديم مشروع مجتمعي باسم جامعة {participation.participant.university}</div>
                      <input type="text" required value={projTitle} onChange={(e) => setProjTitle(e.target.value)} placeholder="عنوان المشروع" className="login-input" />
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        <textarea rows={2} value={projProblem} onChange={(e) => setProjProblem(e.target.value)} placeholder="وصف المشكلة الطلابية" className="login-input" />
                        <textarea rows={2} value={projSolution} onChange={(e) => setProjSolution(e.target.value)} placeholder="الحل المقترح والأثر المتوقع" className="login-input" />
                      </div>
                      <input type="text" value={projObjectives} onChange={(e) => setProjObjectives(e.target.value)} placeholder="أهداف المشروع (اختياري)" className="login-input" />
                      <button type="submit" disabled={busyId === 'submit-proj'} className="tap-target rounded-xl bg-[#752026] px-4 py-2 text-xs font-bold text-[#F2E9E2]">
                        إرسال المشروع للمراجعة
                      </button>
                    </form>
                  </section>
                )}
              </div>
            )}

            {/* TAB 4: ACHIEVEMENTS & PRIVACY-SAFE SHARING */}
            {activeTab === 'achievements' && (
              <div className="space-y-6">
                <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'إجمالي النقاط', value: participation.participant.totalPoints },
                    { label: 'المهام المنجزة', value: participation.participant.completedTasksCount },
                    { label: 'البازل المكتملة', value: participation.participant.completedPuzzlesCount },
                    { label: 'أيام النشاط', value: participation.participant.activeDays },
                    { label: 'السلسلة الحالية', value: `${participation.participant.currentStreak} يوم` },
                    { label: 'أطول سلسلة', value: `${participation.participant.longestStreak} يوم` },
                    { label: 'التحديات المكتملة', value: participation.challenges.filter((c) => c.completed).length },
                    { label: 'ترتيب جامعتك', value: participation.universityRank ? `#${participation.universityRank}` : '—' },
                  ].map((item) => (
                    <div key={item.label} className="section-card p-4 text-center">
                      <div className="text-xl font-extrabold text-[#752026]">{item.value}</div>
                      <div className="text-xs text-gray-500 mt-0.5">{item.label}</div>
                    </div>
                  ))}
                </section>

                {/* Privacy-controlled Share Card */}
                <section className="section-card p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-[#752026]">مشاركة إنجازك بخصوصية تامة</h2>
                      <p className="text-xs text-gray-500">اختر العناصر التي ترغب بإظهارها. لا تُعرض عباداتك الخاصة أو بريدك أو هاتفك إطلاقًا.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={downloadShareCard}
                        className="tap-target inline-flex items-center gap-1.5 rounded-xl bg-[#752026] px-4 py-2 text-xs font-bold text-[#F2E9E2]"
                      >
                        <Download size={15} /> تنزيل بطاقة الإنجاز
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleShare(
                            `حققت ${participation.participant.totalPoints} نقطة مع جامعة ${participation.participant.university} في ${program.name}!`,
                          )
                        }
                        className="tap-target inline-flex items-center gap-1.5 rounded-xl border border-[#752026]/20 px-4 py-2 text-xs font-bold text-[#752026]"
                      >
                        <Share2 size={15} /> مشاركة الرابط
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs text-[#350E15]">
                    {[
                      { key: 'showPoints', label: 'إظهار إجمالي النقاط' },
                      { key: 'showRank', label: 'إظهار ترتيب الجامعة' },
                      { key: 'showPuzzles', label: 'إظهار البازل المكتملة' },
                      { key: 'showStreak', label: 'إظهار أطول سلسلة التزام' },
                    ].map((opt) => {
                      const checked = participation.participant.sharePreferences[opt.key as keyof typeof participation.participant.sharePreferences];
                      return (
                        <label key={opt.key} className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const nextPrefs = {
                                ...participation.participant.sharePreferences,
                                [opt.key]: e.target.checked,
                              };
                              void postAction({ action: 'update-share-prefs', ...nextPrefs }, 'share-prefs');
                            }}
                            className="h-4 w-4 accent-[#752026]"
                          />
                          {opt.label}
                        </label>
                      );
                    })}
                  </div>
                </section>

                {/* Personal Points History */}
                <section className="section-card p-6 space-y-3">
                  <h2 className="text-base font-bold text-[#752026]">سجل إنجازاتك الأخير</h2>
                  {participation.recentActivity.length === 0 ? (
                    <p className="text-sm text-gray-500">لا توجد عمليات مسجلة بعد.</p>
                  ) : (
                    <div className="divide-y divide-[#752026]/10">
                      {participation.recentActivity.map((act) => (
                        <div key={act.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                          <div>
                            <div className="font-medium text-[#350E15]">{act.reason || SOURCE_LABELS[act.sourceType] || act.sourceType}</div>
                            <div className="text-xs text-gray-500">
                              {SOURCE_LABELS[act.sourceType] || act.sourceType} • {act.activityDate}
                            </div>
                          </div>
                          <span className={`font-bold ${act.points >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                            {act.points >= 0 ? `+${act.points}` : act.points}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        ) : (
          /* PUBLIC LANDING CONTENT (Unauthenticated or not yet joined) */
          <div className="space-y-6">
            {/* Public University Leaderboard */}
            {rankings && (
              <section className="section-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-[#752026] flex items-center gap-2">
                    <Trophy size={20} className="text-[#D6AD63]" /> ترتيب الجامعات المباشر
                  </h2>
                  <div className="flex gap-1.5 rounded-xl bg-[#F2E9E2] p-1">
                    {[
                      { id: 'today', label: 'اليوم' },
                      { id: 'week', label: 'هذا الأسبوع' },
                      { id: 'season', label: 'الموسم كاملًا' },
                    ].map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setRankPeriod(p.id as typeof rankPeriod)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          rankPeriod === p.id ? 'bg-[#752026] text-[#F2E9E2]' : 'text-[#350E15]'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
                {activeRankRows.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-6">
                    السباق جاهز للانطلاق! كن أول من يسجّل نقاطًا لجامعتك.
                  </p>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-3">
                    {activeRankRows.map((row) => (
                      <div key={row.university} className="flex items-center justify-between rounded-xl border border-[#752026]/12 bg-white p-4">
                        <div className="flex items-center gap-3">
                          <span className="w-8 h-8 rounded-full bg-[#D6AD63]/25 text-[#752026] flex items-center justify-center font-bold text-sm">
                            {row.rank}
                          </span>
                          <div>
                            <div className="font-bold text-[#350E15]">جامعة {row.university}</div>
                            <div className="text-xs text-gray-500">{row.participantCount} مشارك</div>
                          </div>
                        </div>
                        <div className="font-extrabold text-[#752026]">{row.totalPoints} نقطة</div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* How it works & Prizes */}
            <div className="grid md:grid-cols-2 gap-6">
              {Array.isArray(program.config?.instructions) && program.config.instructions.length > 0 && (
                <section className="section-card p-6 space-y-3">
                  <h2 className="text-base font-bold text-[#752026]">كيف تشارك في البرنامج؟</h2>
                  <ol className="space-y-2.5 text-sm text-[#350E15]/85 list-decimal list-inside">
                    {program.config.instructions.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </section>
              )}

              {Array.isArray(program.config?.prizes) && program.config.prizes.length > 0 && (
                <section className="section-card p-6 space-y-3">
                  <h2 className="text-base font-bold text-[#752026] flex items-center gap-2">
                    <Award size={18} className="text-[#D6AD63]" /> الجوائز والتكريم
                  </h2>
                  <ul className="space-y-2 text-sm text-[#350E15]/85 list-disc list-inside">
                    {program.config.prizes.map((pr, i) => (
                      <li key={i}>{pr}</li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            {/* Public Preview of Task Categories & Challenges */}
            {data.categories.length > 0 && (
              <section className="section-card p-6 space-y-4">
                <h2 className="text-base font-bold text-[#752026]">محاور المهام اليومية</h2>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {data.categories.map((cat) => (
                    <div key={cat.id} className="rounded-xl bg-[#F2E9E2]/60 p-4 space-y-1">
                      <div className="font-bold text-sm text-[#752026]">{cat.title}</div>
                      <p className="text-xs text-gray-600 leading-relaxed">{cat.description}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Announcements */}
            {data.announcements.length > 0 && (
              <section className="section-card p-6 space-y-3">
                <h2 className="text-base font-bold text-[#752026] flex items-center gap-2">
                  <Megaphone size={18} /> إعلانات البرنامج
                </h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  {data.announcements.map((a) => (
                    <div key={a.id} className="rounded-xl bg-[#F2E9E2]/50 p-4 space-y-1">
                      <div className="font-bold text-sm text-[#752026]">{a.title}</div>
                      <p className="text-xs text-[#350E15]/80">{a.body}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* FAQ */}
            {Array.isArray(program.config?.faq) && program.config.faq.length > 0 && (
              <section className="section-card p-6 space-y-3">
                <h2 className="text-base font-bold text-[#752026]">الأسئلة الشائعة</h2>
                <div className="space-y-2.5">
                  {program.config.faq.map((item, i) => (
                    <details key={i} className="rounded-xl border border-[#752026]/12 bg-white p-3.5">
                      <summary className="cursor-pointer font-semibold text-sm text-[#350E15]">{item.q}</summary>
                      <p className="mt-2 text-xs text-gray-600 leading-relaxed">{item.a}</p>
                    </details>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

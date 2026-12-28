'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Award, CheckCircle2, KeyRound, Loader2, LogOut, Mail, ShieldAlert, Trash2, User } from 'lucide-react';
import { Link, Navigate, useNavigate } from '../lib/navigation';
import { useSession } from '../auth/useSession';
import PageHeading, { PageEmblem } from '../components/shared/PageIdentity';

interface ParticipationSummary {
  id: string;
  programSlug: string;
  programName: string;
  seasonTitle: string;
  university: string;
  totalPoints: number;
  completedTasksCount: number;
  completedPuzzlesCount: number;
  currentStreak: number;
  longestStreak: number;
  activeDays: number;
}

interface AccountInfo {
  userId: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
  pendingEmail: string | null;
  phone: string;
  university: string;
  gender: string;
  marketingConsent: boolean;
  accountType: 'owner' | 'volunteer' | 'student';
  volunteerId: string | null;
  deletionRequestedAt: string | null;
}

export default function StudentAccount() {
  const { status, user, signOut, refresh } = useSession();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [universities, setUniversities] = useState<string[]>([]);
  const [participations, setParticipations] = useState<ParticipationSummary[]>([]);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [university, setUniversity] = useState('');
  const [gender, setGender] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [emailPassword, setEmailPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');

  const [deletePassword, setDeletePassword] = useState('');
  const [deleteReason, setDeleteReason] = useState('');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [devToken, setDevToken] = useState<{ token: string; purpose: string } | null>(null);

  const loadAccount = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/student/account', { cache: 'no-store', credentials: 'same-origin' });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'تعذر تحميل بيانات الحساب.');
      setAccount(data.account);
      setUniversities(data.universities || []);
      setParticipations(data.participations || []);
      setFullName(data.account.fullName || '');
      setPhone(data.account.phone || '');
      setUniversity(data.account.university || '');
      setGender(data.account.gender || '');
      setMarketingConsent(Boolean(data.account.marketingConsent));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل الحساب.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === 'authenticated') void loadAccount();
  }, [status, loadAccount]);

  if (status === 'anonymous') return <Navigate to="/login?next=/account" replace />;

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/student/account', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, phone, university, gender, marketingConsent }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'تعذر حفظ التعديلات.');
      setNotice('تم تحديث بيانات حسابك بنجاح.');
      await refresh({ force: true });
      await loadAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال.');
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError('كلمتا المرور غير متطابقتين.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/student/account', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'change-password', currentPassword, newPassword, confirmPassword }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'تعذر تغيير كلمة المرور.');
      setNotice(data.message || 'تم تغيير كلمة المرور.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال.');
    } finally {
      setBusy(false);
    }
  }

  async function requestEmailChange(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    setDevToken(null);
    try {
      const res = await fetch('/api/student/account', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'request-email-change', currentPassword: emailPassword, newEmail }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'تعذر طلب تغيير البريد.');
      setNotice(data.message || 'تم إرسال رابط التأكيد.');
      if (data.devVerificationToken) setDevToken({ token: data.devVerificationToken, purpose: 'change_email' });
      setEmailPassword('');
      setNewEmail('');
      await loadAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال.');
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    setBusy(true);
    setError('');
    setNotice('');
    setDevToken(null);
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resend' }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'تعذر إعادة الإرسال.');
      setNotice(data.message || 'تم إرسال رابط تأكيد جديد.');
      if (data.devVerificationToken) setDevToken({ token: data.devVerificationToken, purpose: 'verify_email' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال.');
    } finally {
      setBusy(false);
    }
  }

  async function requestDeletion(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/student/account', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'request-deletion', currentPassword: deletePassword, reason: deleteReason }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'تعذر تسجيل طلب الحذف.');
      setNotice(data.message || 'تم تسجيل طلب حذف الحساب.');
      setDeletePassword('');
      setDeleteReason('');
      await loadAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    navigate('/', { replace: true });
  }

  return (
    <main className="app-shell sahwa-page-surface pt-24 sm:pt-28 pb-12">
      <PageEmblem />
      <div className="page-container relative z-10 max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <PageHeading
            title="حسابي في صحوة"
            description="إدارة بياناتك الشخصية، سجل مشاركاتك في البرامج، وإعدادات الأمان."
          />
          <div className="flex flex-wrap gap-2">
            {user?.accessRole !== 'student' && (
              <Link to="/team" className="tap-target rounded-xl border border-[#752026]/20 bg-white px-4 py-2 text-sm font-semibold text-[#752026] hover:bg-[#752026]/5">
                مساحة فريق صحوة
              </Link>
            )}
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="tap-target inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
            >
              <LogOut size={16} /> تسجيل الخروج
            </button>
          </div>
        </div>

        {notice && <p role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900">{notice}</p>}
        {error && <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800">{error}</p>}
        {devToken && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">
            رابط التأكيد (بيئة التطوير):{' '}
            <Link
              to={`/verify-email?token=${encodeURIComponent(devToken.token)}&purpose=${devToken.purpose}`}
              className="underline font-bold"
            >
              انقر هنا للتأكيد
            </Link>
          </div>
        )}

        {loading || !account ? (
          <div className="section-card p-10 text-center text-gray-500">
            <Loader2 className="mx-auto animate-spin mb-2" size={24} />
            جارٍ تحميل بيانات الحساب…
          </div>
        ) : (
          <div className="grid gap-6">
            {/* Email verification banner */}
            {!account.emailVerified && account.email && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-sm text-amber-900">
                  <ShieldAlert size={20} />
                  <span>بريدك الإلكتروني <strong>{account.email}</strong> غير موثّق بعد. التوثيق ضروري لاستعادة كلمة المرور.</span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void resendVerification()}
                  className="tap-target rounded-xl bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800"
                >
                  إرسال رابط التأكيد
                </button>
              </div>
            )}

            {/* Program participation & achievements summary */}
            <section className="section-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#752026] flex items-center gap-2">
                  <Award size={20} /> مشاركاتي وإنجازاتي في البرامج
                </h2>
                <Link to="/ramadan" className="text-sm font-semibold text-[#752026] hover:underline">
                  فتح برنامج رمضان
                </Link>
              </div>
              {participations.length === 0 ? (
                <p className="text-sm text-gray-600">لم تنضم إلى أي برنامج تفاعلي بعد. يمكنك البدء من صفحة <Link to="/ramadan" className="text-[#752026] font-semibold underline">برنامج صحوة الرمضاني</Link>.</p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-4">
                  {participations.map((p) => (
                    <div key={p.id} className="rounded-xl border border-[#752026]/12 bg-[#F2E9E2]/40 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <Link to={p.programSlug === 'ramadan' ? '/ramadan' : `/programs/${p.programSlug}`} className="font-bold text-[#752026] hover:underline">
                          {p.programName}
                        </Link>
                        <span className="text-xs rounded-full bg-[#752026]/10 text-[#752026] px-2.5 py-0.5">{p.university}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center pt-1">
                        <div className="rounded-lg bg-white p-2">
                          <div className="text-lg font-bold text-[#752026]">{p.totalPoints}</div>
                          <div className="text-[11px] text-gray-500">نقطة</div>
                        </div>
                        <div className="rounded-lg bg-white p-2">
                          <div className="text-lg font-bold text-[#752026]">{p.completedTasksCount}</div>
                          <div className="text-[11px] text-gray-500">مهمة</div>
                        </div>
                        <div className="rounded-lg bg-white p-2">
                          <div className="text-lg font-bold text-[#752026]">{p.currentStreak}</div>
                          <div className="text-[11px] text-gray-500">أيام متتالية</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Personal information */}
            <section className="section-card p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#752026] flex items-center gap-2">
                <User size={20} /> البيانات الشخصية
              </h2>
              <form onSubmit={saveProfile} className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[#350E15] mb-1">الاسم الكامل</label>
                  <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="login-input" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#350E15] mb-1">رقم الهاتف الدولي</label>
                  <input type="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+905xxxxxxxxx" className="login-input" />
                </div>
                {account.accountType === 'student' && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-[#350E15] mb-1">الجامعة</label>
                      <select value={university} onChange={(e) => setUniversity(e.target.value)} className="login-input">
                        {!universities.includes(university) && university && <option value={university}>{university}</option>}
                        {universities.map((u) => <option key={u} value={u}>{u}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-[#350E15] mb-1">النوع</label>
                      <select value={gender} onChange={(e) => setGender(e.target.value)} className="login-input">
                        <option value="شاب">شاب</option>
                        <option value="بنت">طالبة</option>
                      </select>
                    </div>
                  </>
                )}
                <div className="sm:col-span-2 flex items-center justify-between flex-wrap gap-3 pt-2">
                  <label className="flex items-center gap-2 text-sm text-[#350E15] cursor-pointer">
                    <input type="checkbox" checked={marketingConsent} onChange={(e) => setMarketingConsent(e.target.checked)} className="h-4 w-4 accent-[#752026]" />
                    تلقي إشعارات اختيارية عن برامج صحوة القادمة
                  </label>
                  <button type="submit" disabled={busy} className="tap-target rounded-xl bg-[#752026] px-5 py-2.5 text-sm font-medium text-[#F2E9E2] hover:bg-[#350E15] disabled:opacity-60">
                    حفظ البيانات
                  </button>
                </div>
              </form>
            </section>

            {/* Email change & Password change */}
            <div className="grid md:grid-cols-2 gap-6">
              <section className="section-card p-6 space-y-4">
                <h2 className="text-base font-bold text-[#752026] flex items-center gap-2">
                  <Mail size={18} /> البريد الإلكتروني
                </h2>
                <p className="text-xs text-gray-600">
                  الحالي: <strong dir="ltr">{account.email || 'غير مسجل'}</strong>{' '}
                  {account.emailVerified && <CheckCircle2 size={14} className="inline text-emerald-600" />}
                </p>
                {account.pendingEmail && (
                  <p className="text-xs text-amber-800">بانتظار التأكيد: <strong dir="ltr">{account.pendingEmail}</strong></p>
                )}
                <form onSubmit={requestEmailChange} className="space-y-3">
                  <input type="email" dir="ltr" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="البريد الإلكتروني الجديد" className="login-input" />
                  <input type="password" dir="ltr" required value={emailPassword} onChange={(e) => setEmailPassword(e.target.value)} placeholder="كلمة المرور الحالية للتأكيد" className="login-input" />
                  <button type="submit" disabled={busy} className="tap-target w-full rounded-xl border border-[#752026] px-4 py-2.5 text-sm font-medium text-[#752026] hover:bg-[#752026]/5">
                    تغيير البريد الإلكتروني
                  </button>
                </form>
              </section>

              <section className="section-card p-6 space-y-4">
                <h2 className="text-base font-bold text-[#752026] flex items-center gap-2">
                  <KeyRound size={18} /> تغيير كلمة المرور
                </h2>
                <form onSubmit={changePassword} className="space-y-3">
                  <input type="password" dir="ltr" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="كلمة المرور الحالية" className="login-input" />
                  <input type="password" dir="ltr" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="كلمة المرور الجديدة" className="login-input" />
                  <input type="password" dir="ltr" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="تأكيد كلمة المرور الجديدة" className="login-input" />
                  <button type="submit" disabled={busy} className="tap-target w-full rounded-xl bg-[#752026] px-4 py-2.5 text-sm font-medium text-[#F2E9E2] hover:bg-[#350E15]">
                    تحديث كلمة المرور
                  </button>
                </form>
              </section>
            </div>

            {/* Account Deletion Request */}
            {account.accountType !== 'owner' && (
              <section className="section-card p-6 border border-red-200/70 space-y-3">
                <h2 className="text-base font-bold text-red-800 flex items-center gap-2">
                  <Trash2 size={18} /> طلب حذف الحساب
                </h2>
                {account.deletionRequestedAt ? (
                  <p className="text-sm text-red-700">تم تسجيل طلب حذف حسابك بالفعل وهو قيد المعالجة الإدارية.</p>
                ) : (
                  <form onSubmit={requestDeletion} className="grid sm:grid-cols-3 gap-3 items-end">
                    <input type="password" dir="ltr" required value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} placeholder="كلمة المرور الحالية للتأكيد" className="login-input" />
                    <input type="text" value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} placeholder="سبب الطلب (اختياري)" className="login-input" />
                    <button type="submit" disabled={busy} className="tap-target rounded-xl bg-red-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-800">
                      تقديم طلب حذف الحساب
                    </button>
                  </form>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

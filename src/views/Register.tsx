'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, UserPlus } from 'lucide-react';
import { Link, Navigate, useNavigate, useSearchParams } from '../lib/navigation';
import { useSession } from '../auth/useSession';
import PageHeading, { PageEmblem } from '../components/shared/PageIdentity';

export default function Register() {
  const [search] = useSearchParams();
  const next = search.get('next');
  const destination = next && /^\/(?:ramadan|account|programs\/[a-z0-9-]+)$/.test(next) ? next : '/ramadan';
  const navigate = useNavigate();
  const { status, refresh } = useSession();

  const [universities, setUniversities] = useState<string[]>(['استنيا', 'بيلجي', 'جليشيم']);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+90');
  const [university, setUniversity] = useState('استنيا');
  const [requestedUniversity, setRequestedUniversity] = useState('');
  const [requestedCity, setRequestedCity] = useState('');
  const [gender, setGender] = useState('شاب');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [devToken, setDevToken] = useState('');

  useEffect(() => {
    fetch('/api/auth/register', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.universities) && data.universities.length) {
          setUniversities(data.universities);
          setUniversity((prev) => (prev === '__request__' || data.universities.includes(prev) ? prev : data.universities[0]));
        }
      })
      .catch(() => { /* keep defaults */ });
  }, []);

  if (status === 'authenticated' && !devToken) return <Navigate to={destination} replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (password !== confirmPassword) {
      setError('كلمتا المرور غير متطابقتين.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          email,
          phone,
          university,
          requestedUniversity: university === '__request__' ? requestedUniversity : '',
          requestedCity: university === '__request__' ? requestedCity : '',
          gender,
          password,
          confirmPassword,
          marketingConsent,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || 'تعذر إنشاء الحساب. راجع البيانات وحاول مجددًا.');
      }
      await refresh({ force: true });
      if (data?.devVerificationToken) {
        setDevToken(data.devVerificationToken);
      } else {
        navigate(destination, { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال. حاول مجددًا.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="app-shell sahwa-page-surface pt-24 sm:pt-28 pb-12">
      <PageEmblem />
      <div className="page-container relative z-10">
        <div className="mx-auto max-w-lg">
          <PageHeading
            title="إنشاء حساب طلابي في صحوة"
            description="سجّل حسابك للمشاركة في برنامج صحوة الرمضاني وبرامج صحوة الطلابية القادمة."
          />

          <section className="section-card p-6 sm:p-8" aria-labelledby="register-heading">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-11 h-11 rounded-xl bg-[#752026]/[0.08] flex items-center justify-center text-[#752026]">
                <UserPlus size={20} aria-hidden="true" />
              </div>
              <div>
                <h2 id="register-heading" className="text-lg font-bold text-[#752026]">بيانات الحساب الجديد</h2>
                <p className="text-xs text-gray-500">يمكنك الدخول لاحقًا بالبريد الإلكتروني أو رقم الهاتف.</p>
              </div>
            </div>

            {devToken ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900 space-y-2">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 size={18} /> تم إنشاء حسابك وتسجيل دخولك بنجاح!
                  </div>
                  <p>يرجى تأكيد بريدك الإلكتروني لتفعيل ميزة استعادة كلمة المرور.</p>
                  <Link
                    to={`/verify-email?token=${encodeURIComponent(devToken)}`}
                    className="inline-block underline font-semibold text-emerald-800"
                  >
                    تأكيد البريد الإلكتروني الآن (بيئة التطوير)
                  </Link>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(destination, { replace: true })}
                  className="tap-target w-full rounded-xl bg-[#752026] px-5 py-3.5 text-[#F2E9E2] font-medium hover:bg-[#350E15] transition-colors"
                >
                  المتابعة إلى البرنامج
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4" aria-busy={submitting}>
                <div>
                  <label htmlFor="reg-name" className="block text-sm font-medium text-[#350E15] mb-1.5">الاسم الكامل</label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    minLength={3}
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={submitting}
                    className="login-input"
                    placeholder="الاسم الثلاثي"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="reg-email" className="block text-sm font-medium text-[#350E15] mb-1.5">البريد الإلكتروني</label>
                    <input
                      id="reg-email"
                      type="email"
                      dir="ltr"
                      required
                      maxLength={254}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={submitting}
                      className="login-input"
                      placeholder="student@example.com"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-phone" className="block text-sm font-medium text-[#350E15] mb-1.5">رقم الهاتف (مع رمز الدولة)</label>
                    <input
                      id="reg-phone"
                      type="tel"
                      dir="ltr"
                      required
                      maxLength={24}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      disabled={submitting}
                      className="login-input"
                      placeholder="+905xxxxxxxxx"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="reg-university" className="block text-sm font-medium text-[#350E15] mb-1.5">الجامعة</label>
                    <select
                      id="reg-university"
                      value={university}
                      onChange={(e) => setUniversity(e.target.value)}
                      disabled={submitting}
                      className="login-input"
                    >
                      {universities.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                      <option value="__request__">جامعتي غير موجودة — طلب إضافة</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="reg-gender" className="block text-sm font-medium text-[#350E15] mb-1.5">النوع</label>
                    <select
                      id="reg-gender"
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      disabled={submitting}
                      className="login-input"
                    >
                      <option value="شاب">شاب</option>
                      <option value="بنت">طالبة</option>
                    </select>
                  </div>
                </div>

                {university === '__request__' && (
                  <div className="rounded-xl border border-[#D6AD63]/40 bg-[#F2E9E2]/60 p-4 space-y-3">
                    <p className="text-xs font-semibold text-[#752026]">طلب إضافة جامعة جديدة</p>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={120}
                        value={requestedUniversity}
                        onChange={(e) => setRequestedUniversity(e.target.value)}
                        placeholder="اسم الجامعة"
                        className="login-input"
                      />
                      <input
                        type="text"
                        maxLength={80}
                        value={requestedCity}
                        onChange={(e) => setRequestedCity(e.target.value)}
                        placeholder="المدينة (اختياري)"
                        className="login-input"
                      />
                    </div>
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="reg-password" className="block text-sm font-medium text-[#350E15] mb-1.5">كلمة المرور</label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        type={showPassword ? 'text' : 'password'}
                        dir="ltr"
                        required
                        minLength={8}
                        maxLength={128}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        disabled={submitting}
                        className="login-input login-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="tap-target absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center rounded-lg text-gray-400 hover:text-[#752026]"
                        aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reg-confirm" className="block text-sm font-medium text-[#350E15] mb-1.5">تأكيد كلمة المرور</label>
                    <input
                      id="reg-confirm"
                      type={showPassword ? 'text' : 'password'}
                      dir="ltr"
                      required
                      minLength={8}
                      maxLength={128}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      disabled={submitting}
                      className="login-input"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#350E15]/80 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={marketingConsent}
                    onChange={(e) => setMarketingConsent(e.target.checked)}
                    disabled={submitting}
                    className="h-4 w-4 mt-0.5 accent-[#752026]"
                  />
                  <span>أوافق اختياريًا على تلقي إشعارات حول برامج صحوة وفعالياتها المستقبلية (يمكنك تعديل هذا الخيار في أي وقت).</span>
                </label>

                <p className="text-[11px] text-gray-500 leading-relaxed">
                  نجمع فقط البيانات الضرورية لإدارة حسابك ومشاركتك في برامج صحوة. لا تُعرض بياناتك الشخصية أو عباداتك اليومية للعامة، ويمكنك طلب حذف حسابك في أي وقت من إعدادات الحساب.
                </p>

                {error && (
                  <p role="alert" className="rounded-xl bg-red-50/80 border border-red-200 px-4 py-3 text-sm text-red-800">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="tap-target w-full flex items-center justify-center gap-3 rounded-xl bg-[#752026] px-5 py-3.5 text-[#F2E9E2] font-medium hover:bg-[#350E15] disabled:opacity-60 transition-colors"
                >
                  {submitting ? <Loader2 size={19} className="animate-spin" /> : <ArrowLeft size={19} />}
                  {submitting ? 'جارٍ إنشاء الحساب…' : 'إنشاء الحساب والانضمام'}
                </button>
              </form>
            )}

            <div className="mt-6 pt-5 border-t border-[#752026]/10 text-center text-sm text-[#350E15]/80">
              لديك حساب بالفعل؟{' '}
              <Link to={next ? `/login?next=${encodeURIComponent(next)}` : '/login'} className="font-bold text-[#752026] hover:underline">
                تسجيل الدخول
              </Link>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

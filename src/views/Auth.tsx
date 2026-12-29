'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, LockKeyhole, UserPlus } from 'lucide-react';
import { Link, Navigate, useNavigate, useSearchParams } from '../lib/navigation';
import { useSession } from '../auth/useSession';
import PageHeading, { PageEmblem } from '../components/shared/PageIdentity';

export type AuthTab = 'login' | 'register';

interface AuthProps {
  initialTab?: AuthTab;
}

export default function Auth({ initialTab = 'login' }: AuthProps) {
  const [search] = useSearchParams();
  const requestedPath = search.get('next');
  const safeRequested =
    requestedPath && /^\/(?:team(?:\/[a-z-]+){0,2}|studio|ramadan|account|programs\/[a-z0-9-]+)$/.test(requestedPath)
      ? requestedPath
      : null;
  const registerDest =
    requestedPath && /^\/(?:ramadan|account|programs\/[a-z0-9-]+)$/.test(requestedPath)
      ? requestedPath
      : '/ramadan';

  const navigate = useNavigate();
  const { status, user, error: sessionError, signIn, refresh } = useSession();

  const [tab, setTab] = useState<AuthTab>(initialTab);

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const checking = status === 'loading';
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Register state
  const [universities, setUniversities] = useState<string[]>(['استنيا', 'بيلجي', 'جليشيم']);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+90');
  const [university, setUniversity] = useState('استنيا');
  const [requestedUniversity, setRequestedUniversity] = useState('');
  const [requestedCity, setRequestedCity] = useState('');
  const [gender, setGender] = useState('شاب');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regError, setRegError] = useState('');
  const [devToken, setDevToken] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (typeof fetch !== 'function') return;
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

  const defaultDest =
    user?.accessRole === 'student' || user?.accountType === 'student'
      ? safeRequested && !safeRequested.startsWith('/team') && safeRequested !== '/studio'
        ? safeRequested
        : '/ramadan'
      : safeRequested || '/team';

  if (status === 'authenticated' && !devToken) {
    return <Navigate to={tab === 'register' ? registerDest : defaultDest} replace />;
  }

  function switchTab(nextTab: AuthTab) {
    setTab(nextTab);
    setLoginError('');
    setRegError('');
  }

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (checking || loginSubmitting) return;
    setLoginSubmitting(true);
    setLoginError('');
    try {
      await signIn({ identifier, password: loginPassword, remember });
    } catch (reason) {
      setLoginError(reason instanceof Error ? reason.message : 'تعذر الاتصال. تحقق من الإنترنت وحاول مرة أخرى.');
      setLoginSubmitting(false);
    }
  }

  async function handleRegisterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (regSubmitting) return;
    if (regPassword !== confirmPassword) {
      setRegError('كلمتا المرور غير متطابقتين.');
      return;
    }
    setRegSubmitting(true);
    setRegError('');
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
          password: regPassword,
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
        navigate(registerDest, { replace: true });
      }
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'تعذر الاتصال. حاول مجددًا.');
    } finally {
      setRegSubmitting(false);
    }
  }

  const loginBusy = checking || loginSubmitting;

  return (
    <main className="app-shell sahwa-page-surface pt-24 sm:pt-28 pb-10 sm:pb-12">
      <PageEmblem />

      <div className="page-container relative z-10">
        <div className={`mx-auto transition-all duration-200 ${tab === 'register' ? 'max-w-lg' : 'max-w-md'}`}>
          <PageHeading
            title={tab === 'login' ? 'تسجيل الدخول إلى صحوة' : 'إنشاء حساب طلابي في صحوة'}
            description={
              tab === 'register'
                ? 'سجّل حسابك للمشاركة في برنامج صحوة الرمضاني وبرامج صحوة الطلابية القادمة.'
                : undefined
            }
          />

          <section
            className="section-card p-6 sm:p-8"
            aria-labelledby={tab === 'login' ? 'login-heading' : 'register-heading'}
          >
            {/* Unified Auth Tab Switcher */}
            <div
              role="tablist"
              aria-label="خيارات الحساب"
              className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#752026]/[0.06] p-1.5 mb-7"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'login'}
                onClick={() => switchTab('login')}
                className={`tap-target flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-all ${
                  tab === 'login'
                    ? 'bg-[#752026] text-[#F2E9E2] shadow-sm'
                    : 'text-[#350E15]/80 hover:text-[#752026] hover:bg-white/50'
                }`}
              >
                <LockKeyhole size={16} aria-hidden="true" />
                <span>تسجيل الدخول</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'register'}
                onClick={() => switchTab('register')}
                className={`tap-target flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-all ${
                  tab === 'register'
                    ? 'bg-[#752026] text-[#F2E9E2] shadow-sm'
                    : 'text-[#350E15]/80 hover:text-[#752026] hover:bg-white/50'
                }`}
              >
                <UserPlus size={16} aria-hidden="true" />
                <span>إنشاء حساب</span>
              </button>
            </div>

            {tab === 'login' ? (
              <div role="tabpanel">
                <h2 id="login-heading" className="sr-only">تسجيل الدخول</h2>
                <form onSubmit={handleLoginSubmit} className="space-y-5" aria-busy={loginBusy}>
                  <div>
                    <label htmlFor="login-identifier" className="block text-sm font-medium text-[#350E15] mb-2">
                      البريد الإلكتروني أو رقم الهاتف
                    </label>
                    <input
                      id="login-identifier"
                      type="text"
                      name="username"
                      dir="ltr"
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="name@example.com أو +905xxxxxxxxx"
                      value={identifier}
                      onChange={(event) => setIdentifier(event.target.value)}
                      required
                      maxLength={254}
                      disabled={loginBusy}
                      className="login-input"
                      aria-describedby="login-identifier-hint"
                    />
                    <p id="login-identifier-hint" className="mt-1.5 text-xs text-gray-500">
                      يمكنك الدخول بالبريد الإلكتروني أو رقم الهاتف الدولي، أو اسم المستخدم للمتطوعين.
                    </p>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label htmlFor="login-password" className="block text-sm font-medium text-[#350E15]">
                        كلمة المرور
                      </label>
                      <Link to="/reset-password" className="text-xs font-medium text-[#752026] hover:underline">
                        نسيت كلمة المرور؟
                      </Link>
                    </div>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showLoginPassword ? 'text' : 'password'}
                        name="password"
                        dir="ltr"
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(event) => setLoginPassword(event.target.value)}
                        required
                        maxLength={256}
                        disabled={loginBusy}
                        aria-describedby={loginError ? 'login-error' : undefined}
                        className="login-input login-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((value) => !value)}
                        className="tap-target absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center rounded-lg text-gray-400 hover:text-[#752026]"
                        aria-label={showLoginPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                        aria-pressed={showLoginPassword}
                      >
                        {showLoginPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                      </button>
                    </div>
                  </div>
                  <label className="flex items-center gap-2.5 text-sm text-[#350E15] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(event) => setRemember(event.target.checked)}
                      disabled={loginBusy}
                      className="h-4 w-4 accent-[#752026]"
                    />
                    تذكرني على هذا الجهاز
                  </label>
                  {(loginError || sessionError) && (
                    <p id="login-error" role="alert" className="rounded-xl bg-red-50/80 border border-red-200 px-4 py-3 text-sm text-red-800">
                      {loginError || sessionError}
                      {status === 'error' && (
                        <button type="button" onClick={() => void refresh({ force: true })} className="underline block mt-2">
                          إعادة التحقق
                        </button>
                      )}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={loginBusy}
                    className="tap-target w-full flex items-center justify-center gap-3 rounded-xl bg-[#752026] px-5 py-3.5 text-[#F2E9E2] font-medium hover:bg-[#350E15] disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                  >
                    {loginBusy ? <Loader2 size={19} className="animate-spin" aria-hidden="true" /> : <ArrowLeft size={19} aria-hidden="true" />}
                    {checking ? 'جارٍ التحقق…' : loginSubmitting ? 'جارٍ الدخول…' : 'تسجيل الدخول'}
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-[#752026]/10 text-center text-sm text-[#350E15]/80">
                  ليس لديك حساب بعد؟{' '}
                  <button
                    type="button"
                    onClick={() => switchTab('register')}
                    className="font-bold text-[#752026] hover:underline"
                  >
                    إنشاء حساب طلابي جديد
                  </button>
                </div>
              </div>
            ) : (
              <div role="tabpanel">
                <h2 id="register-heading" className="sr-only">بيانات الحساب الجديد</h2>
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
                      onClick={() => navigate(registerDest, { replace: true })}
                      className="tap-target w-full rounded-xl bg-[#752026] px-5 py-3.5 text-[#F2E9E2] font-medium hover:bg-[#350E15] transition-colors"
                    >
                      المتابعة إلى البرنامج
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleRegisterSubmit} className="space-y-4" aria-busy={regSubmitting}>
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
                        disabled={regSubmitting}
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
                          disabled={regSubmitting}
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
                          disabled={regSubmitting}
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
                          disabled={regSubmitting}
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
                          disabled={regSubmitting}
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
                            type={showRegPassword ? 'text' : 'password'}
                            dir="ltr"
                            required
                            minLength={8}
                            maxLength={128}
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            disabled={regSubmitting}
                            className="login-input login-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegPassword((v) => !v)}
                            className="tap-target absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center rounded-lg text-gray-400 hover:text-[#752026]"
                            aria-label={showRegPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                          >
                            {showRegPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label htmlFor="reg-confirm" className="block text-sm font-medium text-[#350E15] mb-1.5">تأكيد كلمة المرور</label>
                        <input
                          id="reg-confirm"
                          type={showRegPassword ? 'text' : 'password'}
                          dir="ltr"
                          required
                          minLength={8}
                          maxLength={128}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          disabled={regSubmitting}
                          className="login-input"
                        />
                      </div>
                    </div>

                    <label className="flex items-start gap-2.5 text-xs text-[#350E15]/80 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={marketingConsent}
                        onChange={(e) => setMarketingConsent(e.target.checked)}
                        disabled={regSubmitting}
                        className="h-4 w-4 mt-0.5 accent-[#752026]"
                      />
                      <span>أوافق اختياريًا على تلقي إشعارات حول برامج صحوة وفعالياتها المستقبلية (يمكنك تعديل هذا الخيار في أي وقت).</span>
                    </label>

                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      نجمع فقط البيانات الضرورية لإدارة حسابك ومشاركتك في برامج صحوة. لا تُعرض بياناتك الشخصية أو عباداتك اليومية للعامة، ويمكنك طلب حذف حسابك في أي وقت من إعدادات الحساب.
                    </p>

                    {regError && (
                      <p role="alert" className="rounded-xl bg-red-50/80 border border-red-200 px-4 py-3 text-sm text-red-800">
                        {regError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={regSubmitting}
                      className="tap-target w-full flex items-center justify-center gap-3 rounded-xl bg-[#752026] px-5 py-3.5 text-[#F2E9E2] font-medium hover:bg-[#350E15] disabled:opacity-60 transition-colors"
                    >
                      {regSubmitting ? <Loader2 size={19} className="animate-spin" /> : <ArrowLeft size={19} />}
                      {regSubmitting ? 'جارٍ إنشاء الحساب…' : 'إنشاء الحساب والانضمام'}
                    </button>
                  </form>
                )}

                <div className="mt-6 pt-5 border-t border-[#752026]/10 text-center text-sm text-[#350E15]/80">
                  لديك حساب بالفعل؟{' '}
                  <button
                    type="button"
                    onClick={() => switchTab('login')}
                    className="font-bold text-[#752026] hover:underline"
                  >
                    تسجيل الدخول
                  </button>
                </div>
              </div>
            )}
          </section>

          <div className="text-center mt-6">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="tap-target inline-flex items-center gap-2 text-sm text-gray-500 hover:text-[#7F373B]"
            >
              العودة لموقع صحوة <ArrowLeft size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}

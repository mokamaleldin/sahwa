'use client';

import { useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, Loader2, LockKeyhole } from 'lucide-react';
import { Link, Navigate, useNavigate, useSearchParams } from '../lib/navigation';
import { useSession } from '../auth/useSession';
import PageHeading, { PageEmblem } from '../components/shared/PageIdentity';

export default function Login() {
  const [search] = useSearchParams();
  const requestedPath = search.get('next');
  const safeRequested =
    requestedPath && /^\/(?:team(?:\/[a-z-]+){0,2}|studio|ramadan|account|programs\/[a-z0-9-]+)$/.test(requestedPath)
      ? requestedPath
      : null;
  const navigate = useNavigate();
  const { status, user, error: sessionError, signIn, refresh } = useSession();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const checking = status === 'loading';
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const defaultDest =
    user?.accessRole === 'student' || user?.accountType === 'student'
      ? safeRequested && !safeRequested.startsWith('/team') && safeRequested !== '/studio'
        ? safeRequested
        : '/ramadan'
      : safeRequested || '/team';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (checking || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await signIn({ identifier, password, remember });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر الاتصال. تحقق من الإنترنت وحاول مرة أخرى.');
      setSubmitting(false);
    }
  }

  const busy = checking || submitting;
  if (status === 'authenticated') return <Navigate to={defaultDest} replace />;

  return (
    <>
      <main className="app-shell sahwa-page-surface pt-24 sm:pt-28 pb-6 sm:pb-12">
        <PageEmblem />

        <div className="page-container relative z-10">
          <div className="mx-auto max-w-md">
            <PageHeading
              title="تسجيل الدخول إلى صحوة"
              description="ادخل بحسابك الطلابي أو حسابك التطوعي باستخدام البريد الإلكتروني أو رقم الهاتف."
            />

            <section className="section-card p-6 sm:p-9" aria-labelledby="login-heading">
              <div className="flex items-center gap-3 mb-7">
                <div className="w-11 h-11 rounded-xl bg-[#752026]/[0.08] flex items-center justify-center text-[#752026]">
                  <LockKeyhole size={20} aria-hidden="true" />
                </div>
                <h2 id="login-heading" className="text-lg font-bold text-[#752026]">تسجيل الدخول</h2>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5" aria-busy={busy}>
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
                    disabled={busy}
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
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      dir="ltr"
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      required
                      maxLength={256}
                      disabled={busy}
                      aria-describedby={error ? 'login-error' : undefined}
                      className="login-input login-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      className="tap-target absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center rounded-lg text-gray-400 hover:text-[#752026]"
                      aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>
                </div>
                <label className="flex items-center gap-2.5 text-sm text-[#350E15] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                    disabled={busy}
                    className="h-4 w-4 accent-[#752026]"
                  />
                  تذكرني على هذا الجهاز
                </label>
                {(error || sessionError) && (
                  <p id="login-error" role="alert" className="rounded-xl bg-red-50/80 border border-red-200 px-4 py-3 text-sm text-red-800">
                    {error || sessionError}
                    {status === 'error' && (
                      <button type="button" onClick={() => void refresh({ force: true })} className="underline block mt-2">
                        إعادة التحقق
                      </button>
                    )}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="tap-target w-full flex items-center justify-center gap-3 rounded-xl bg-[#752026] px-5 py-3.5 text-[#F2E9E2] font-medium hover:bg-[#350E15] disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  {busy ? <Loader2 size={19} className="animate-spin" aria-hidden="true" /> : <ArrowLeft size={19} aria-hidden="true" />}
                  {checking ? 'جارٍ التحقق…' : submitting ? 'جارٍ الدخول…' : 'تسجيل الدخول'}
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-[#752026]/10 text-center text-sm text-[#350E15]/80">
                ليس لديك حساب بعد؟{' '}
                <Link
                  to={safeRequested ? `/register?next=${encodeURIComponent(safeRequested)}` : '/register'}
                  className="font-bold text-[#752026] hover:underline"
                >
                  إنشاء حساب طلابي جديد
                </Link>
              </div>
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
    </>
  );
}

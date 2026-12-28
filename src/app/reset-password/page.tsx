'use client';

import { useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { Link, useSearchParams } from '../../lib/navigation';
import PageHeading, { PageEmblem } from '../../components/shared/PageIdentity';

export default function ResetPasswordPage() {
  const [search] = useSearchParams();
  const initialToken = search.get('token') || '';
  const [mode, setMode] = useState<'request' | 'confirm'>(initialToken ? 'confirm' : 'request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [devResetToken, setDevResetToken] = useState('');

  async function handleRequest(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/auth/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'request', email }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'تعذر تنفيذ الطلب.');
      setMessage(data.message || 'تم استلام طلبك.');
      if (data.devResetToken) setDevResetToken(data.devResetToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm(e: FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError('كلمتا المرور غير متطابقتين.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/auth/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'confirm', token, newPassword, confirmPassword }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'تعذر تعيين كلمة المرور الجديدة.');
      setMessage(data.message || 'تم تحديث كلمة المرور بنجاح.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-shell sahwa-page-surface pt-24 sm:pt-28 pb-12">
      <PageEmblem />
      <div className="page-container relative z-10">
        <div className="mx-auto max-w-md">
          <PageHeading
            title="استعادة كلمة المرور"
            description="تتم استعادة الحساب عبر البريد الإلكتروني الموثّق."
          />

          <section className="section-card p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#752026]/[0.08] flex items-center justify-center text-[#752026]">
                <KeyRound size={20} />
              </div>
              <h2 className="text-lg font-bold text-[#752026]">
                {mode === 'request' ? 'طلب رابط الاستعادة' : 'تعيين كلمة مرور جديدة'}
              </h2>
            </div>

            {mode === 'request' ? (
              <form onSubmit={handleRequest} className="space-y-4">
                <div>
                  <label htmlFor="reset-email" className="block text-sm font-medium text-[#350E15] mb-1.5">
                    البريد الإلكتروني المسجل
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    dir="ltr"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={busy}
                    className="login-input"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="tap-target w-full flex items-center justify-center gap-2 rounded-xl bg-[#752026] px-5 py-3 text-[#F2E9E2] font-medium hover:bg-[#350E15] disabled:opacity-60"
                >
                  {busy ? <Loader2 size={18} className="animate-spin" /> : <ArrowLeft size={18} />}
                  إرسال رابط الاستعادة
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirm} className="space-y-4">
                <div>
                  <label htmlFor="reset-token" className="block text-sm font-medium text-[#350E15] mb-1.5">رمز الاستعادة</label>
                  <input
                    id="reset-token"
                    type="text"
                    dir="ltr"
                    required
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    disabled={busy}
                    className="login-input"
                  />
                </div>
                <div>
                  <label htmlFor="reset-new-pw" className="block text-sm font-medium text-[#350E15] mb-1.5">كلمة المرور الجديدة</label>
                  <input
                    id="reset-new-pw"
                    type="password"
                    dir="ltr"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    disabled={busy}
                    className="login-input"
                  />
                </div>
                <div>
                  <label htmlFor="reset-confirm-pw" className="block text-sm font-medium text-[#350E15] mb-1.5">تأكيد كلمة المرور</label>
                  <input
                    id="reset-confirm-pw"
                    type="password"
                    dir="ltr"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={busy}
                    className="login-input"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="tap-target w-full flex items-center justify-center gap-2 rounded-xl bg-[#752026] px-5 py-3 text-[#F2E9E2] font-medium hover:bg-[#350E15] disabled:opacity-60"
                >
                  {busy ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
                  حفظ كلمة المرور الجديدة
                </button>
              </form>
            )}

            {error && <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800">{error}</p>}
            {message && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900 space-y-2">
                <p>{message}</p>
                {devResetToken && (
                  <button
                    type="button"
                    onClick={() => {
                      setToken(devResetToken);
                      setMode('confirm');
                      setMessage('');
                    }}
                    className="underline font-semibold text-emerald-800"
                  >
                    متابعة التعيين برمز التطوير
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-4 border-t border-[#752026]/10 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'request' ? 'confirm' : 'request');
                  setError('');
                  setMessage('');
                }}
                className="text-[#752026] hover:underline"
              >
                {mode === 'request' ? 'لدي رمز استعادة بالفعل' : 'طلب رابط جديد'}
              </button>
              <Link to="/login" className="text-gray-600 hover:text-[#752026]">العودة لتسجيل الدخول</Link>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

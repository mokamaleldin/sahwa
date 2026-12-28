'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import { Link, useSearchParams } from '../../lib/navigation';
import { useSession } from '../../auth/useSession';
import PageHeading, { PageEmblem } from '../../components/shared/PageIdentity';

export default function VerifyEmailPage() {
  const [search] = useSearchParams();
  const token = search.get('token') || '';
  const purpose = search.get('purpose') === 'change_email' ? 'change_email' : 'verify_email';
  const { refresh } = useSession();
  const [state, setState] = useState<'loading' | 'ok' | 'error'>(token ? 'loading' : 'error');
  const [message, setMessage] = useState(token ? 'جارٍ التحقق من الرابط…' : 'رمز التحقق غير موجود.');

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch('/api/auth/verify', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, purpose }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error || 'رابط التحقق غير صالح أو منتهي الصلاحية.');
        if (active) {
          setState('ok');
          setMessage(data?.message || 'تم تأكيد البريد الإلكتروني بنجاح.');
          void refresh({ force: true });
        }
      })
      .catch((err) => {
        if (active) {
          setState('error');
          setMessage(err instanceof Error ? err.message : 'تعذر التحقق من البريد.');
        }
      });
    return () => { active = false; };
  }, [token, purpose, refresh]);

  return (
    <main className="app-shell sahwa-page-surface pt-24 sm:pt-28 pb-12">
      <PageEmblem />
      <div className="page-container relative z-10">
        <div className="mx-auto max-w-md">
          <PageHeading title="تأكيد البريد الإلكتروني" description="توثيق بريدك الإلكتروني لحماية الحساب واستعادته." />
          <section className="section-card p-6 sm:p-8 text-center space-y-5">
            {state === 'loading' && <Loader2 className="mx-auto animate-spin text-[#752026]" size={36} />}
            {state === 'ok' && <CheckCircle2 className="mx-auto text-emerald-600" size={40} />}
            {state === 'error' && <ShieldAlert className="mx-auto text-red-600" size={40} />}
            <p className="text-base font-medium text-[#350E15]">{message}</p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link to="/ramadan" className="tap-target rounded-xl bg-[#752026] px-5 py-2.5 text-sm font-medium text-[#F2E9E2]">
                الذهاب لبرنامج رمضان
              </Link>
              <Link to="/account" className="tap-target rounded-xl border border-[#752026]/20 px-5 py-2.5 text-sm font-medium text-[#752026]">
                حسابي
              </Link>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

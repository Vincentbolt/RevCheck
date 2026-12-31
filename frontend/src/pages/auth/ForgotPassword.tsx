import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthShell from '../../components/AuthShell';
import { api, errorMessage } from '../../api/client';
import { Button, Input, useToast } from '../../components/ui';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const { push } = useToast();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try { await api.post('/auth/forgot-password', { email }); setSent(true); } catch (err) { push('error', errorMessage(err)); } finally { setLoading(false); }
  };
  return (
    <AuthShell title="Reset your password">
      {sent ? (
        <>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">If an account exists for <span className="font-semibold text-af-ink">{email}</span>, a password reset link has been sent. The link is valid for one hour.</p>
          <Link to="/login" className="mt-6 inline-block text-[13px] font-semibold text-brand-300 hover:text-brand-200">← Back to sign in</Link>
        </>
      ) : (
        <form className="space-y-4" onSubmit={submit}>
          <p className="text-sm text-slate-400">Enter your account email and we will send you a reset link.</p>
          <div><label className="label">Email</label><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email" /></div>
          <Button type="submit" loading={loading} className="w-full" size="lg">Send reset link</Button>
          <Link to="/login" className="block text-center text-[13px] font-medium text-slate-400 hover:text-slate-200">← Back to sign in</Link>
        </form>
      )}
    </AuthShell>
  );
}

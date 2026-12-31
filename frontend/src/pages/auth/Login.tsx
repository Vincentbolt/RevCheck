import { useState } from 'react';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import AuthShell from '../../components/AuthShell';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../stores/auth';
import { Button, Input, useToast } from '../../components/ui';
import { api, ApiRequestError, errorMessage } from '../../api/client';

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, loading } = useAuth();
  const { push } = useToast();
  const pending = (location.state as { pendingEmail?: string } | null)?.pendingEmail;
  const [email, setEmail] = useState(pending ?? '');
  const [verify, setVerify] = useState(Boolean(pending));
  const resend = async () => {
    try {
      await api.post('/auth/resend-verification', { email });
      push('success', 'Check your inbox for a new verification link.');
    } catch (err) { setError(errorMessage(err)); }
  };
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const r = await login(email, password, mfaCode || undefined, mfaToken ?? undefined);
      if (r.mfaRequired) { setMfaToken(r.mfaToken ?? null); push('info', 'Enter the 6-digit code from your authenticator app.'); return; }
      push('success', 'Signed in');
      const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname;
      navigate(from ?? '/dashboard', { replace: true });
    } catch (err) {
      const msg = errorMessage(err, 'Login failed');
      setVerify(err instanceof ApiRequestError && err.error.code === 'VERIFY_EMAIL');
      setError(msg);
    }
  };

  return (
    <AuthShell title={mfaToken ? 'Two-factor authentication' : 'Sign in to RevCheck'} subtitle={mfaToken ? 'Confirm it is you with your authenticator code.' : undefined}>
      {mfaToken ? (
        <form className="space-y-4" onSubmit={submit}>
          <div className="flex justify-center text-brand-300"><ShieldCheck size={36} /></div>
          <div>
            <label htmlFor="code" className="label">Authentication code</label>
            <Input id="code" inputMode="numeric" pattern="[0-9]*" maxLength={6} autoFocus className="!h-12 text-center font-mono text-[20px] tracking-[0.4em]" value={mfaCode} onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))} autoComplete="one-time-code" />
          </div>
          {error && <div role="alert" className="alert-danger">{error}</div>}
          <Button type="submit" loading={loading} className="h-12 w-full" size="lg" disabled={mfaCode.length !== 6}>Verify</Button>
          <Button type="button" variant="ghost" className="w-full" onClick={() => setMfaToken(null)}>Back to sign in</Button>
        </form>
      ) : (
        <form className="space-y-4" onSubmit={submit}>
          <div>
            <label htmlFor="email" className="label">Email</label>
            <Input id="email" type="email" required className="!h-10" value={email} placeholder="you@company.com" onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
          <div>
            <label htmlFor="password" className="label">Password</label>
            <div className="relative">
              <Input id="password" type={visible ? 'text' : 'password'} required className="!h-10 pr-11" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 px-3.5 text-slate-400 transition hover:text-white">
                {visible ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {import.meta.env.VITE_PRIVATE_DEMO !== "true" && <Link to="/forgot-password" className="mt-3 inline-block text-[13px] text-slate-300 transition hover:text-white">Forgot password?</Link>}
          </div>
          {error && <div role="alert" className="alert-danger">{error}</div>}
          {verify && <div role="status" className="text-sm">Check your inbox and verify your email before signing in.{' '}
            <button type="button" className="underline" onClick={resend}>Resend verification email</button>
          </div>}
          <Button type="submit" loading={loading} className="h-12 w-full" size="lg">Sign in</Button>
          {import.meta.env.VITE_PRIVATE_DEMO !== "true" && <p className="text-center text-[13px] text-slate-400">New to RevCheck? <Link to="/register" className="font-medium text-brand-300 hover:text-brand-200">Create an organization</Link></p>}
        </form>
      )}
      {import.meta.env.DEV && <details className="mt-8 text-center text-[13px] text-slate-400">
        <summary className="cursor-pointer list-none transition hover:text-white">Demonstration accounts</summary>
        <div className="pop mt-3 border border-[#4d4d4d] p-4 text-left text-[12.5px] leading-relaxed">
          <p>Password for all: <span className="font-mono text-slate-200">RevCheck@Demo2026</span></p>
          <p className="mt-2 font-mono text-[11px] text-slate-300">ashoka-precision.owner@revcheck.demo<br />ashoka-precision.sales.manager@revcheck.demo<br />ashoka-precision.finance.manager@revcheck.demo<br />ashoka-precision.quality.engineer@revcheck.demo<br />thames-fabrication.owner@revcheck.demo<br />gulf-machinery.owner@revcheck.demo</p>
        </div>
      </details>}
    </AuthShell>
  );
}

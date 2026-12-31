import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthShell from '../../components/AuthShell';
import { api } from '../../api/client';
import { Button, Spinner } from '../../components/ui';
import { CheckCircle2, XCircle } from 'lucide-react';

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');
  useEffect(() => { api.post('/auth/verify-email', { token }).then(() => setState('ok')).catch(() => setState('error')); }, [token]);
  return (
    <AuthShell title="Verify your email">
      <div className="flex flex-col items-center gap-4 py-6 text-center">
        {state === 'loading' && <Spinner className="h-8 w-8" />}
        {state === 'ok' && <><CheckCircle2 className="h-10 w-10 text-emerald-400" /><p className="text-sm text-slate-300">Your email address is verified.</p></>}
        {state === 'error' && <><XCircle className="h-10 w-10 text-rose-400" /><p className="text-sm text-slate-300">This link is invalid or has expired. Sign in to request a new one.</p></>}
        <Link to="/login"><Button variant="secondary">Sign in</Button></Link>
      </div>
    </AuthShell>
  );
}

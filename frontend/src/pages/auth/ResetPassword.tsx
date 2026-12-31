import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthShell from '../../components/AuthShell';
import { api, errorMessage } from '../../api/client';
import { Button, Field, Input, useToast } from '../../components/ui';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { push } = useToast();
  const navigate = useNavigate();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw !== pw2) { setError('Passwords do not match.'); return; }
    if (pw.length < 10) { setError('Use at least 10 characters.'); return; }
    setLoading(true);
    try { await api.post('/auth/reset-password', { token, newPassword: pw }); push('success', 'Password updated. Sign in with your new password.'); navigate('/login'); }
    catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  };
  return (
    <AuthShell title="Choose a new password">
      <form className="space-y-4" onSubmit={submit}>
        <Field label="New password" hint="At least 10 characters with a letter and a number."><Input type="password" required minLength={10} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
        <Field label="Confirm password" error={error}><Input type="password" required value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></Field>
        {!error && <div />}
        <Button type="submit" loading={loading} className="w-full" size="lg" disabled={!token}>Update password</Button>
        <Link to="/login" className="block text-center text-[13px] font-medium text-slate-400 hover:text-slate-200">← Back to sign in</Link>
      </form>
    </AuthShell>
  );
}

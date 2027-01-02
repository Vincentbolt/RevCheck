import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthShell from '../../components/AuthShell';
import { api, errorMessage } from '../../api/client';
import { Button, Field, Input, useToast } from '../../components/ui';

export default function AcceptInvitation() {
  const [params] = useSearchParams();
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? params.get('token') ?? '';
  const [form, setForm] = useState({ name: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { push } = useToast();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError('');
    try {
      const { data } = await api.post<{ organizationName: string; role: string }>('/invitations/accept', { token, name: form.name, password: form.password });
      push('success', `You have joined ${data.organizationName} as ${data.role.toLowerCase().replace('_', ' ')}. Sign in to continue.`);
      document.location.assign('/login');
    } catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  };
  return (
    <AuthShell title="Join your team on RevCheck" subtitle="Set up your account to accept the invitation.">
      <form className="space-y-4" onSubmit={submit}>
        <Field label="Your name"><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" /></Field>
        <Field label="Choose a password" hint="At least 10 characters with a letter and a number." error={error}><Input type="password" required minLength={10} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" /></Field>
        <Button type="submit" loading={loading} className="h-12 w-full" size="lg" disabled={!token}>Accept invitation</Button>
        <Link to="/login" className="block text-center text-[13px] text-slate-400 hover:text-slate-200">← Back to sign in</Link>
      </form>
    </AuthShell>
  );
}

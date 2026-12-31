import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import AuthShell from '../../components/AuthShell';
import { useAuth } from '../../stores/auth';
import { Button, Field, Input, Select, useToast } from '../../components/ui';
import { errorMessage } from '../../api/client';

const INDUSTRIES = [['PRECISION_MANUFACTURING', 'Precision manufacturing'], ['METAL_FABRICATION', 'Metal fabrication'], ['INDUSTRIAL_MACHINERY', 'Industrial machinery'], ['ELECTRICAL_COMPONENTS', 'Electrical components'], ['AUTOMOTIVE_COMPONENTS', 'Automotive components'], ['ELECTRONICS_MANUFACTURING', 'Electronics manufacturing'], ['INDUSTRIAL_DISTRIBUTION', 'Industrial distribution'], ['TEXTILE_EXPORTERS', 'Textile exporters'], ['PACKAGING_MANUFACTURERS', 'Packaging manufacturers'], ['FURNITURE_MANUFACTURING', 'Furniture manufacturing']];
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD'];

export default function Register() {
  const { register } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', companyName: '', industry: 'PRECISION_MANUFACTURING', country: 'India', currency: 'INR' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (form.password.length < 10) errs.password = 'Use at least 10 characters.';
    else if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) errs.password = 'Include at least one letter and one number.';
    if (!form.companyName.trim()) errs.companyName = 'Company name is required.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setLoading(true);
    try {
      if (await register(form) === 'pending') {
        navigate('/login', { replace: true, state: { pendingEmail: form.email } });
        return;
      }
      push('success', 'Organization created. Welcome to RevCheck.');
      navigate('/onboarding', { replace: true });
    } catch (err) {
      const e2 = err as { details?: Record<string, string> };
      if (e2.details && Object.keys(e2.details).length) setErrors(e2.details); else push('error', errorMessage(err));
    } finally { setLoading(false); }
  };

  return (
    <AuthShell title="Create your organization" subtitle="Start with a free evaluation — 20 orders, no card required.">
      <form className="space-y-4" onSubmit={submit} noValidate>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Your name" required error={errors.name}><Input value={form.name} onChange={set('name')} autoComplete="name" required /></Field>
          <Field label="Work email" required error={errors.email}><Input type="email" value={form.email} onChange={set('email')} autoComplete="email" required /></Field>
        </div>
        <Field label="Password" required error={errors.password} hint="At least 10 characters with a letter and a number."><Input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" minLength={10} required /></Field>
        <Field label="Company name" required error={errors.companyName}><Input value={form.companyName} onChange={set('companyName')} autoComplete="organization" required /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Industry"><Select value={form.industry} onChange={set('industry')}>{INDUSTRIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
          <Field label="Currency"><Select value={form.currency} onChange={set('currency')}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
        </div>
        <Field label="Country"><Input value={form.country} onChange={set('country')} autoComplete="country-name" /></Field>
        <Button type="submit" loading={loading} className="h-12 w-full" size="lg">Create organization</Button>
        <p className="text-center text-[13px] text-slate-400">Already have an account? <Link to="/login" className="font-medium text-brand-300 hover:text-brand-200">Sign in</Link></p>
        <p className="text-center text-[11.5px] leading-relaxed text-slate-600">By creating an account you agree to the <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.</p>
      </form>
    </AuthShell>
  );
}

import { api, errorMessage } from '../../api/client';
import { useEffect, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Copy, Info } from 'lucide-react';
import { Reveal } from '../../components/motion';

const COUNTRIES = ['India', 'United Arab Emirates', 'Singapore', 'United Kingdom', 'United States', 'Australia', 'Canada', 'Germany', 'France', 'Netherlands', 'Switzerland', 'Italy', 'Spain', 'Sweden', 'Norway', 'Denmark', 'Poland', 'Ireland', 'Belgium', 'Austria', 'Portugal', 'Czechia', 'Turkey', 'Saudi Arabia', 'Qatar', 'Oman', 'Bahrain', 'Kuwait', 'Israel', 'South Africa', 'Egypt', 'Nigeria', 'Kenya', 'Morocco', 'Bangladesh', 'Sri Lanka', 'Nepal', 'Pakistan', 'Thailand', 'Vietnam', 'Malaysia', 'Indonesia', 'Philippines', 'Japan', 'South Korea', 'China', 'Taiwan', 'Hong Kong', 'Mexico', 'Brazil', 'Argentina', 'Chile', 'Colombia', 'Peru', 'Other'];
const INDUSTRIES = ['Precision manufacturing', 'Metal fabrication', 'Industrial machinery', 'Electrical and electronics', 'Automotive components', 'Aerospace components', 'Industrial distribution', 'Packaging', 'Textiles', 'Furniture', 'Other'];
const VOLUMES = ['Under 20', '20–50', '51–100', '101–200', '201–500', '501–2,000', 'More than 2,000', 'Not sure'];


interface Form { name: string; email: string; company: string; country: string; industry: string; volume: string; message: string }
const EMPTY: Form = { name: '', email: '', company: '', country: '', industry: '', volume: '', message: '' };
type Errors = Partial<Record<keyof Form, string>>;

function validate(f: Form): Errors {
  const e: Errors = {};
  if (f.name.trim().length < 2) e.name = 'Enter your name.';
  if (!f.email.trim()) e.email = 'Enter your work email.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = 'Enter a valid email address.';
  if (f.company.trim().length < 2) e.company = 'Enter your company name.';
  if (!f.country) e.country = 'Select a country.';
  if (!f.industry) e.industry = 'Select an industry.';
  if (!f.volume) e.volume = 'Select a monthly order volume.';
  if (f.message.length > 2000) e.message = 'Keep the message under 2,000 characters.';
  return e;
}

function summary(f: Form) {
  return ['RevCheck — sales request', `Name: ${f.name}`, `Work email: ${f.email}`, `Company: ${f.company}`, `Country: ${f.country}`, `Industry: ${f.industry}`, `Monthly order volume: ${f.volume}`, `Message: ${f.message.trim() || '—'}`].join('\n');
}

export default function ContactSales() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [submitted, setSubmitted] = useState<Form | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  useEffect(() => { document.title = 'Contact sales — RevCheck'; }, []);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setForm((s) => ({ ...s, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState('');
  const [receipt, setReceipt] = useState('');
  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e = validate(form);
    setErrors(e);
    if (Object.keys(e).length) return;
    if (sending) return;
    setSending(true);
    setFailure('');
    try {
      const result = await api.post<{id: string}>('/public/sales-requests', { ...form, email: form.email.trim() });
      setReceipt(result.data.id);
      setSubmitted(form);
    } catch (err) {
      setFailure(errorMessage(err, 'Unable to confirm receipt. Please try again.'));
      return;
    } finally {
      setSending(false);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const copy = async () => {
    if (!submitted) return;
    try { await navigator.clipboard.writeText(summary(submitted)); setCopied(true); setCopyFailed(false); }
    catch { setCopyFailed(true); }
  };

  const field = (label: string, key: keyof Form, control: ReactNode, required = true) => (
    <div className="lp-field">
      <label htmlFor={`contact-${key}`}>{label}{!required && <b>optional</b>}</label>
      {control}
      {errors[key] && <p className="lp-err" role="alert">{errors[key]}</p>}
    </div>
  );
  const inputProps = (key: keyof Form) => ({ id: `contact-${key}`, className: 'lp-input', value: form[key], 'aria-invalid': !!errors[key], onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(key, e.target.value) });

  return (
    <div>
      <section className="lp-wrap" style={{ paddingTop: 72, paddingBottom: 56 }}>
        <Reveal>
          <p className="lp-kicker">Contact sales</p>
          <h1 style={{ fontSize: 'clamp(36px,5vw,64px)' }}>Talk to someone about your orders</h1>
          <p className="lp-lead">Tell us about your order volume and document set. We will suggest a plan, a pilot on your own documents and — for Enterprise — the integration scope.</p>
        </Reveal>
        <div className="lp-callout">
          This form sends your details to the sales team for this installation. Please omit confidential order data.
        </div>
      </section>

      <section className="lp-wrap" style={{ paddingBottom: 96 }} aria-label="Sales request">
        {submitted ? (
          <div className="lp-2col" style={{ marginTop: 0 }}>
            <div>
              <p className="lp-kicker"><Check size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />Request received</p>
              <h2 style={{ fontSize: 'clamp(26px,3.4vw,40px)', marginTop: 12 }}>Thank you, {submitted.name}</h2>
              <p style={{ fontSize: 15.5, lineHeight: 1.6, marginTop: 16 }}>Your enquiry is saved. Keep this reference for follow-up · {receipt}</p>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 24 }}>
                <button type="button" className="lp-btn" onClick={copy}><Copy size={16} /> {copied ? 'Copied' : 'Copy the summary'}</button>
                <button type="button" className="lp-btn lp-ghost" onClick={() => { setForm(EMPTY); setSubmitted(null); setCopied(false); setCopyFailed(false); }}>Fill in another request</button>
              </div>
              {copyFailed && <p className="lp-err" style={{ marginTop: 12 }}>The browser blocked clipboard access. Select the text below and copy it manually.</p>}
              <p className="lp-help" style={{ marginTop: 16 }}>Prefer to evaluate first? <Link to="/register" style={{ color: 'var(--acc)', textDecoration: 'underline' }}>Start the free evaluation</Link> of 20 orders without contacting anyone.</p>
            </div>
            <div>
              <pre className="lp-code" style={{ marginTop: 0, fontSize: 13, whiteSpace: 'pre-wrap' }}>{summary(submitted)}</pre>
            </div>
          </div>
        ) : (
          <form className="lp-2col" style={{ marginTop: 0 }} onSubmit={submit} noValidate>
            <div className="lp-form">
              {field('Full name', 'name', <input {...inputProps('name')} autoComplete="name" />)}
              {field('Work email', 'email', <input {...inputProps('email')} type="email" inputMode="email" autoComplete="email" placeholder="name@company.com" />)}
              {field('Company', 'company', <input {...inputProps('company')} autoComplete="organization" />)}
              {field('Country', 'country', <select {...inputProps('country')}><option value="">Select a country</option>{COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}</select>)}
              {field('Industry', 'industry', <select {...inputProps('industry')}><option value="">Select an industry</option>{INDUSTRIES.map((c) => <option key={c} value={c}>{c}</option>)}</select>)}
              {field('Monthly order volume', 'volume', <select {...inputProps('volume')}><option value="">Select a range</option>{VOLUMES.map((c) => <option key={c} value={c}>{c}</option>)}</select>)}
              <div className="full">
                {field('What would you like to solve?', 'message', <textarea {...inputProps('message')} rows={5} placeholder="Example: customers send revised POs with lower prices and extra requirements that we never bill." />, false)}
              </div>
              <div className="full" style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                <button type="submit" disabled={sending} className="lp-btn">{sending ? "Sending…" : "Send request"} <ArrowRight size={16} /></button>
                {failure && <span className="lp-err" role="alert">{failure}</span>}
              </div>
            </div>
            <div>
              <p className="lp-kicker mut">What to include</p>
              <ul className="lp-checks" style={{ marginTop: 14 }}>
                {['How many customer orders you receive per month, and how many arrive as PDFs, scans or emails.', 'Who checks purchase orders against quotations today, and roughly how long one order takes.', 'A recent example where a price, quantity, drawing revision, delivery date or term differed from the quotation.', 'Which ERP or spreadsheet you use, and whether you need data to stay in a specific country or on your own servers.'].map((t) => <li key={t}><Check size={15} /><span>{t}</span></li>)}
              </ul>
              <div className="lp-callout"><Info size={16} style={{ color: 'var(--acc)' }} /> <b>Enterprise plans</b> · Ask about deployment, integration scope and support. See <Link to="/pricing" style={{ color: 'var(--acc)', textDecoration: 'underline' }}>pricing</Link>.</div>
              <p className="lp-help">You can also estimate the return for yourself with the <Link to="/roi-calculator" style={{ color: 'var(--acc)', textDecoration: 'underline' }}>ROI calculator</Link>.</p>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}

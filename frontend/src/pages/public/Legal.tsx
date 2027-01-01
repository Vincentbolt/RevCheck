import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Reveal } from '../../components/motion';

/** Bracketed placeholder for details the operator of an instance must fill in before production use. */
const PH = (t: string) => <span className="ph">[{t}]</span>;
const A = (to: string, label: string) => <Link to={to} style={{ color: 'var(--acc)', textDecoration: 'underline' }}>{label}</Link>;

const PRIVACY = [
  { id: 'controller', title: 'Who we are', body: (
    <>
      <p>This RevCheck instance is operated by {PH('Operating company')}, {PH('Registered address')}, incorporated in {PH('Jurisdiction')} ("we", "us"). For the purposes of applicable data protection law, the operator of the instance is the controller of the personal data described in this notice. {PH('Data protection officer or privacy contact, if appointed')}</p>
    </>) },
  { id: 'data', title: 'What personal data we process', body: (
    <>
      <ul>
        <li><b>Sales enquiries</b> include your contact details, company, country, industry, order volume and message. This installation stores these details for follow-up and can forward them to its sales inbox.</li>
        <li><b>Account data:</b> name, work email address, a hashed password, role and department, an optional multi-factor authentication secret, and session records.</li>
        <li><b>Organisation data:</b> your organisation's name, settings, rules, team membership and invitations.</li>
        <li><b>Business documents you upload:</b> purchase orders, quotations, revisions, emails, drawings, invoices and similar files, together with the values extracted from them. These documents may contain the names and contact details of your customers' and your own employees.</li>
        <li><b>Usage and audit records:</b> actions taken, the actor, timestamps, before and after values, and IP addresses.</li>
        <li><b>Billing records:</b> plan, invoices and payment references. If online payment is enabled, card details are handled by the payment provider and never reach RevCheck.</li>
        <li><b>Support requests:</b> the content of requests you submit and the resulting correspondence.</li>
      </ul>
    </>) },
  { id: 'purposes', title: 'Why we process it', body: (
    <>
      <p>We process this data to provide, secure, support and bill the service; to keep an audit trail of decisions; and to meet legal obligations. The legal bases relied on are {PH('Legal basis for your jurisdiction, e.g. performance of a contract, legitimate interests, consent')}.</p>
    </>) },
  { id: 'ai', title: 'AI processing and sub-processors', body: (
    <>
      <p>Document text and page images are sent to the AI provider configured for this instance — {PH('AI provider and processing location')} — only when a hosted provider is selected. With a local OpenAI-compatible endpoint, or with the deterministic extraction mode, document content is not sent to any external AI service. Email delivery ({PH('Email provider')}), storage ({PH('Storage provider and region')}) and, where enabled, payment processing ({PH('Payment provider')}) are performed by the providers named here. The current list of sub-processors is available on request at {PH('Privacy contact email')}.</p>
    </>) },
  { id: 'retention', title: 'Where data is stored and for how long', body: (
    <>
      <p>Data is stored in {PH('Hosting provider, country and region')}. We keep account and organisation data for as long as the account is active and for {PH('Retention period after account closure')} afterwards, unless you ask us to delete it earlier. Audit records are retained for {PH('Audit log retention period')}. {PH('International transfer mechanism, if data leaves your jurisdiction')}</p>
    </>) },
  { id: 'sharing', title: 'Who we share it with', body: (
    <>
      <p>We do not sell personal data. We share it only with the providers listed under sub-processors, with professional advisers, and where required by law. Other users in your organisation can see the business documents and records you add, according to their role.</p>
    </>) },
  { id: 'security', title: 'Security measures', body: (
    <>
      <p>This build implements the following technical and organisational measures:</p>
      <ul>
        <li><b>Tenant isolation:</b> every record belongs to an organisation and access is restricted to that organisation in the data layer.</li>
        <li><b>Authentication:</b> JWT access tokens with a short lifetime, revocable refresh sessions, BCrypt password hashing, rate limiting on authentication endpoints, and optional multi-factor authentication with time-based one-time codes.</li>
        <li><b>Audit logs:</b> an append-only record of actions with actor, before and after values and IP address.</li>
        <li><b>Encryption:</b> encryption in transit through TLS at the deployment's entry point; encryption at rest through the storage provider or the server's disk encryption. The application itself does not encrypt stored files.</li>
        <li><b>Data deletion:</b> on request, the operator deletes an organisation's records and documents, and the deletion is logged.</li>
      </ul>
      <p>We do not claim certifications that have not been achieved. {PH('Certifications held, e.g. ISO/IEC 27001, SOC 2 — list only if achieved')}. Compliance with specific data protection regimes such as the GDPR depends on the operator's configuration and is not asserted here.</p>
    </>) },
  { id: 'rights', title: 'Your rights and data deletion', body: (
    <>
      <p>Depending on your jurisdiction, you may have the right to access, correct, export or delete your personal data, and to object to or restrict processing. Ask the administrator of your organisation first, or contact us at {PH('Privacy contact email')}. We respond within {PH('Response time required by law')}. Data deletion is handled on request; there is no self-service deletion for tenant administrators in this build.</p>
    </>) },
  { id: 'contact', title: 'Changes and contact', body: (
    <>
      <p>We update this notice when the service or the law changes; the current version is always on this page. Last updated: {PH('Date')}. Questions: {PH('Operating company')}, {PH('Registered address')}, {PH('Privacy contact email')}.</p>
    </>) },
];

const TERMS = [
  { id: 'acceptance', title: '1. Acceptance of these terms', body: (
    <>
      <p>These Terms of Use govern your access to this RevCheck instance, operated by {PH('Operating company')} ("we", "us"). By creating an account or using the service you agree to these terms. If you act on behalf of an organisation, you confirm that you are authorised to accept these terms for it.</p>
    </>) },
  { id: 'service', title: '2. The service', body: (
    <>
      <p>RevCheck compares customer purchase orders and related documents against approved quotations, calculates financial exposure and margin deterioration, manages post-order change requests and approvals, detects unbilled work and reconciles invoices. The features available depend on the plan described on the {A('/pricing', 'pricing page')}. We may change or discontinue features; material changes to these terms will be notified {PH('How changes are notified')}.</p>
    </>) },
  { id: 'account', title: '3. Your account', body: (
    <>
      <p>You agree to provide accurate information, to use a work email address you are entitled to use, to keep your credentials confidential and to enable multi-factor authentication where available. You are responsible for activity under your account and for inviting only people you are authorised to involve in your organisation's account.</p>
    </>) },
  { id: 'acceptable', title: '4. Acceptable use', body: (
    <>
      <p>You will not: upload documents you have no right to process; attempt to access another organisation's data; interfere with the service's security, rate limits or audit logging; reverse engineer the software except where the law permits; resell or provide the service to third parties as a service bureau without an agreement; or use the service for unlawful purposes.</p>
    </>) },
  { id: 'ip', title: '5. Your documents and our software', body: (
    <>
      <p>You keep all rights to the documents and data you upload. You grant us a limited licence to host, process and display them only to provide the service to your organisation. We keep all rights to the RevCheck software, which is licensed, not sold.</p>
    </>) },
  { id: 'ai', title: '6. AI output and financial calculations', body: (
    <>
      <p>Values extracted with the help of AI can be wrong and carry a confidence score; review them before relying on them. Financial figures are computed deterministically from the extracted values and the rules you configure, so their accuracy depends on those inputs. People approve discrepancies and change requests; the service does not approve anything on your behalf. You are responsible for decisions, invoices and customer communications made using the service.</p>
    </>) },
  { id: 'communication', title: '7. No autonomous communication', body: (
    <>
      <p>The service does not email, message or call your customers. All communications with your customers about discrepancies, changes or invoices are sent by your team, and you are responsible for them.</p>
    </>) },
  { id: 'plans', title: '8. Plans, payment and taxes', body: (
    <>
      <p>Plans, order volumes and list prices are shown on the pricing page. Listed prices are exclusive of taxes, which are payable by you where applicable. Order volumes are counted per calendar month; there are no overage charges, and further orders require an upgraded plan. Annual billing includes a 15% discount on twelve monthly fees. Paid plan changes start at renewal. Enterprise plans are provisioned by us under a separate agreement. {PH('Cancellation and refund policy')}</p>
    </>) },
  { id: 'availability', title: '9. Availability', body: (
    <>
      <p>The service is provided on an "as available" basis. We work to keep it running and to back up data, but we do not guarantee uninterrupted availability or that backups will be lossless. {PH('Service levels and back-up commitments for paid plans, if offered')}. You are responsible for retaining your own copies of source documents.</p>
    </>) },
  { id: 'data', title: '10. Data protection', body: (
    <>
      <p>Our {A('/privacy', 'Privacy Notice')} explains how we process personal data. If the documents you upload contain personal data of your customers' or suppliers' staff, you are responsible for having a lawful basis to process it and for uploading only what is necessary.</p>
    </>) },
  { id: 'liability', title: '11. Liability', body: (
    <>
      <p>To the maximum extent permitted by law, we are not liable for indirect or consequential loss, loss of profit or loss of business arising from your use of the service. Our total liability under these terms is limited to {PH('Liability cap, e.g. the fees you paid in the preceding 12 months')}. Nothing in these terms excludes liability that cannot be excluded under {PH('Governing law')}.</p>
    </>) },
  { id: 'termination', title: '12. Term and termination', body: (
    <>
      <p>Either party may end the agreement {PH('Notice period')}. On termination your access ends and we delete your organisation's data in line with the Privacy Notice, subject to {PH('Legal retention obligations')}. Sections that by their nature survive termination continue to apply.</p>
    </>) },
  { id: 'law', title: '13. Governing law and disputes', body: (
    <>
      <p>These terms are governed by the laws of {PH('Governing law and jurisdiction')}. Disputes will be resolved by {PH('Dispute resolution process, e.g. the courts of … / arbitration under …')}.</p>
    </>) },
  { id: 'contact', title: '14. Contact', body: (
    <>
      <p>{PH('Operating company')}, {PH('Registered address')}. Legal questions: {PH('Legal contact email')}. Last updated: {PH('Date')}.</p>
    </>) },
];

export default function Legal({ kind }: { kind: 'privacy' | 'terms' }) {
  const privacy = kind === 'privacy';
  const sections = privacy ? PRIVACY : TERMS;
  const title = privacy ? 'Privacy Notice' : 'Terms of Use';
  useEffect(() => { document.title = `${title} — RevCheck`; }, [title]);

  return (
    <div>
      <section className="lp-wrap" style={{ paddingTop: 72, paddingBottom: 48 }}>
        <Reveal>
          <p className="lp-kicker">Legal</p>
          <h1 style={{ fontSize: 'clamp(36px,5vw,64px)' }}>{title}</h1>
          <p className="lp-lead">{privacy
            ? 'What this RevCheck instance processes, why, where it goes and the technical measures that protect it — described as built, not as marketed.'
            : 'The rules for using this RevCheck instance, including the limits of AI output, who approves what, and what we do and do not take responsibility for.'}</p>
        </Reveal>
        <div className="lp-callout">
          <b>Operator notice.</b> This document is a template for the operator of a self-hosted instance. Bracketed items such as {PH('Operating company')} and {PH('Registered address')} are placeholders that the operator must complete before the instance is used in production. It does not assert certifications or regulatory compliance that have not been achieved.
        </div>
      </section>

      <section className="lp-wrap" style={{ paddingBottom: 96 }}>
        <div className="lp-2col" style={{ marginTop: 0 }}>
          <nav aria-label={`${title} contents`} style={{ alignSelf: 'start', position: 'sticky', top: 88 }}>
            <p className="lp-kicker mut">Contents</p>
            <ul style={{ marginTop: 14, display: 'grid', gap: 8, fontSize: 14 }}>
              {sections.map((s, i) => <li key={s.id}><a href={`#${s.id}`} style={{ color: 'var(--mut)' }}>{privacy ? `${i + 1}. ` : ''}{s.title.replace(/^\d+\.\s/, '')}</a></li>)}
            </ul>
            <p className="lp-help" style={{ marginTop: 20 }}>{privacy ? <Link to="/terms" style={{ color: 'var(--acc)', textDecoration: 'underline' }}>Terms of Use</Link> : <Link to="/privacy" style={{ color: 'var(--acc)', textDecoration: 'underline' }}>Privacy Notice</Link>}</p>
          </nav>
          <div className="lp-prose">
            {sections.map((s) => (
              <div key={s.id} id={s.id} style={{ scrollMarginTop: 88 }}>
                <h3>{s.title}</h3>
                {s.body}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

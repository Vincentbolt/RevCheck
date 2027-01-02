import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus } from 'lucide-react';
import { Reveal } from '../../components/motion';

const QA: [string, string | string[]][] = [
  ['Where is our data stored and processed?',
    ['Documents are stored in the storage configured for this deployment — a local directory on the server or an S3-compatible bucket — next to a PostgreSQL database that holds the extracted data and every record.',
      'Document text and page images are sent to the configured AI provider only when a hosted provider is selected. With a local OpenAI-compatible endpoint or the deterministic extraction mode, document content does not leave the server. Ask the operator of your instance for the hosting location and region.']],
  ['How accurate is extraction?',
    ['The default parser uses rules. AI is optional. Job completion and confidence scores do not measure accuracy. Check prices, quantities, dates and revisions against the source before creating an order.',
     'Verification compares recorded fields with the selected customer-accepted quotation. It cannot compare drawing geometry or guarantee that every discrepancy will be found. Engineering review remains necessary.']],
  ['Can we choose the AI provider, or avoid AI entirely?',
    ['Yes. The operator of an instance configures one provider: OpenAI, Azure OpenAI, Anthropic, Gemini, or any OpenAI-compatible endpoint — including a local one. Extraction results always carry their source and confidence, and low-confidence values are marked for a person to confirm.',
      'A deterministic mode uses no external AI at all. It parses text-layer documents (PDF text, CSV, Excel, DOCX, EML) with rules and heuristics and is labelled as such in the interface. Scanned documents and drawings need an AI provider or a local vision model.']],
  ['Which file types can we upload?',
    ['PDF with a text layer or scanned page images, Excel (XLSX, XLS), CSV, DOCX, TXT and EML, and PNG or JPEG images. The default limit is 25 MB per file, and the number of page images read per document is configurable (12 by default).']],
  ['How is the money calculated? Can we trust AI with numbers?',
    ['AI never calculates money. The financial engine computes financial exposure, margin deterioration and recoverable charges in exact decimal arithmetic, stored as fixed-scale decimals. The AI provider only extracts values and drafts explanations; every amount on a dashboard or an invoice reconciliation comes from code you can audit.']],
  ['Who approves a discrepancy or a change request?',
    ['People do. Each verification rule names an approver role and department, and approval policies route by role with a service level in hours; overdue tasks escalate to the organisation owners. RevCheck never approves on anyone\'s behalf, and the customer\'s decision on a change request is recorded by your team with its evidence.']],
  ['Which integrations are available?',
    ['A REST API; opt-in signed webhooks for approved changes and missing charges on approved HTTPS hosts; REST import with field mapping; and CSV or Excel import.',
      'For Tally, map one sales voucher to the RevCheck CSV template and review the preview in Invoice Reconciliation. This is a file import. There is no live Tally sync.',
      'Connector presets exist for Odoo, ERPNext, Tally, Zoho, MRPeasy, SAP, NetSuite, Dynamics 365, Outlook and Gmail. Plainly stated: the presets are provided in the product and have not been certified against every live system, so confirm yours during a pilot. RevCheck sits beside your ERP and does not replace it.']],
  ['How is RevCheck deployed?',
    ['It is a server application (Spring Boot with PostgreSQL) with a web front end. It can be run as a hosted multi-tenant service or self-hosted inside your own network; this build is a self-hosted installation operated by [Operating company]. Documents can be kept on local disk or in an S3-compatible bucket, and email can run through SMTP or be logged only.']],
  ['What security measures are in place?',
    ['Tenant isolation in the data layer: every record belongs to an organisation, and an identifier from another organisation resolves to not found.',
      'Short-lived JWT access tokens with revocable refresh sessions, BCrypt password hashing, per-IP rate limiting on authentication endpoints, optional multi-factor authentication with time-based one-time codes, and an append-only audit log that records actor, action, before and after values and IP address.',
      'Encryption in transit depends on TLS at the deployment\'s entry point; encryption at rest is provided by the storage provider or the server\'s disk encryption, not by the application itself. We claim no certifications we have not achieved.']],
  ['Does RevCheck contact our customers on its own?',
    ['No. RevCheck never emails, messages or calls your customers autonomously. Mail can include account notifications and sales enquiries sent to the configured team inbox. Requests to customers and their decisions are sent and recorded by your team.']],
  ['How is RevCheck priced?',
    ['Five plans: Free evaluation (20 orders in total, ₹0 / $0), Starter (100 orders a month, ₹1,350 or $20 a month), Professional (500 orders a month, ₹2,700 or $40 a month), Business (2,000 orders a month, ₹6,750 or $100 a month) and Enterprise (unlimited orders, custom pricing).',
      'Listed prices; taxes extra; annual billing available. Orders are counted per calendar month on paid plans; there are no overage charges. See the pricing page for the full feature comparison.']],
  ['Is there a trial?',
    ['The Free evaluation is the trial: every new organisation starts on it at sign-up, with 20 orders over 15 days, document upload and extraction, quote-to-PO verification and exposure calculation. No payment details are needed to begin. Change management and approvals start with the Starter plan.']],
  ['What support do we get?',
    ['Free evaluation includes email support; Starter adds standard support; Professional and Business include priority support; Business adds dedicated onboarding; Enterprise includes an SLA and a dedicated success manager. Support for this installation is handled by [Operating company] as operator of the instance.']],
  ['Can our data be deleted?',
    ['Yes, on request. The operator of this instance deletes your organisation\'s records and stored documents when you ask; the deletion is logged in the platform audit trail. There is no self-service delete button for tenant administrators in this build.']],
];

export default function Faq() {
  const [open, setOpen] = useState<number>(-1);
  useEffect(() => { document.title = 'FAQ — RevCheck'; }, []);
  return (
    <div>
      <section className="lp-wrap" style={{ paddingTop: 72, paddingBottom: 40 }}>
        <Reveal>
          <p className="lp-kicker">FAQ</p>
          <h1 style={{ fontSize: 'clamp(36px,5vw,64px)' }}>Questions manufacturers ask before they start</h1>
          <p className="lp-lead">Where the data goes, who approves, how the money is calculated and what things cost — answered as plainly as we can. Anything missing? <Link to="/contact" style={{ color: 'var(--acc)', textDecoration: 'underline' }}>Ask sales</Link>.</p>
        </Reveal>
      </section>

      <section className="lp-wrap lp-sec" style={{ paddingTop: 16, paddingBottom: 96 }} aria-label="Frequently asked questions">
        <div className="lp-acc">
          {QA.map(([q, a], i) => {
            const isOpen = open === i;
            return (
              <div key={q}>
                <button type="button" aria-expanded={isOpen} aria-controls={`faq-panel-${i}`} id={`faq-button-${i}`} onClick={() => setOpen(isOpen ? -1 : i)}>
                  {q}{isOpen ? <Minus size={18} /> : <Plus size={18} />}
                </button>
                {isOpen && (
                  <div id={`faq-panel-${i}`} role="region" aria-labelledby={`faq-button-${i}`}>
                    {(Array.isArray(a) ? a : [a]).map((p) => <p key={p}>{p}</p>)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <p className="lp-help" style={{ marginTop: 28 }}>Legal details are in the <Link to="/privacy" style={{ color: 'var(--acc)', textDecoration: 'underline' }}>Privacy notice</Link> and <Link to="/terms" style={{ color: 'var(--acc)', textDecoration: 'underline' }}>Terms of use</Link>. Technical claims above describe this build as shipped; the operator of an instance can change its configuration.</p>
      </section>
    </div>
  );
}

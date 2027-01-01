/// <reference types="vite/client" />
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { Signals, Station } from './OrderFloor';
import { useInView } from '../hooks/useScrollFx';
import '../styles/home-showcase.css';

// Set VITE_DEMO_VIDEO_URL to a direct browser-playable video source at build time.
const videoUrl = (import.meta.env.VITE_DEMO_VIDEO_URL as string | undefined)?.trim();

function DemoPoster() {
  return <>
    <svg className="rc-blueprint" viewBox="-320 -180 640 360" fill="none" stroke="currentColor" aria-hidden="true">
      <circle r="156" strokeDasharray="3 6" />
      <circle r="134" fill="#a583ff19" strokeWidth="2" />
      <circle r="127" />
      <circle r="102" strokeDasharray="12 6 2 6" />
      <circle r="77" strokeWidth="2" />
      <circle r="66" />
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 45 + 22.5})`}>
          <circle cy="-102" r="13" fill="#271e4e" />
          <circle cy="-102" r="9" />
          <path d="M0 -120v36 M-18 -102h36" opacity=".55" />
        </g>
      ))}
      <path d="M-320 0h640 M0 -180v360" strokeDasharray="24 4 4 4" opacity=".5" />
      <path d="M-12 -134H-216 M-12 134H-216 M-200 -134v268 M-206 -128l12 -12 M-206 140l12 -12 M94 -94l54 -54h104 M54 54l52 52h92" />
    </svg>
    <span className="rc-play"><Play size={28} fill="currentColor" aria-hidden="true" /></span>
    <span className="rc-poster-caption">{videoUrl ? 'Play product demo' : 'Open interactive walkthrough'} <ArrowRight size={16} /></span>
  </>;
}

export function ProductVideo() {
  const { ref, inView } = useInView<HTMLElement>();
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <section ref={ref} data-entered={inView} className="lp-wrap rc-showcase rc-video" aria-labelledby="demo-title">
      <div>
        <h2 id="demo-title">See RevCheck in Action</h2>
        <p className="lp-mut">Discover how RevCheck simplifies commercial verification, identifies discrepancies, prevents revenue leakage, and gives manufacturers greater control over their order-to-payment workflow.</p>
        <a className="lp-btn" href="https://revcheck-demo.onrender.com/">Explore Live RevCheck <ArrowRight size={16} /></a>
      </div>
      <div className="rc-screen">
        {failed ? <div role="status">Video unavailable. <Link to="/demo">Open the interactive walkthrough</Link></div>
          : !videoUrl ? <Link className="rc-poster" to="/demo"><DemoPoster /></Link>
          : playing ? <video aria-label="RevCheck product demo" src={videoUrl} controls playsInline autoPlay onError={() => setFailed(true)} />
          : <button type="button" className="rc-poster" onClick={() => setPlaying(true)}><DemoPoster /></button>}
      </div>
    </section>
  );
}

const stages = [
  { team: 'Sales', label: 'Quotation', title: 'Sales sets the agreed price', detail: 'The customer accepts 500 machined flanges at ₹150 each. RevCheck keeps the accepted quote as the reference.', amount: '₹75,000', caption: 'Accepted quotation' },
  { team: 'Customer', label: 'Purchase Order', title: 'The customer sends a PO', detail: 'The order lists 500 flanges at ₹135 each. Sales confirms the extracted values against the customer’s document.', amount: '₹67,500', caption: 'Customer order' },
  { team: 'RevCheck', label: 'Order Verification', title: 'Compare the PO with the quote', detail: 'RevCheck checks part numbers, quantities, rates and commercial terms. All 500 units match, but the price has changed.', amount: '500 / 500', caption: 'Units ordered / quoted' },
  { team: 'Commercial', label: 'Discrepancy Detection', title: 'Flag the difference before production', detail: 'At ₹15 less per flange, the order could lose ₹7,500. The commercial team asks the customer to confirm the rate.', amount: '₹7,500', caption: 'Potential revenue leakage' },
  { team: 'Production', label: 'Change Management', title: 'Include the new finish', detail: 'The customer confirms ₹150 per flange and requests a new finish. Production costs the change and sales records approval.', amount: '+₹12,000', caption: 'Approved finishing charge' },
  { team: 'Finance', label: 'Invoice Reconciliation', title: 'Check for missing charges', detail: 'Finance reconciles the invoice against the corrected ₹75,000 order and the ₹12,000 finishing charge before sending it.', amount: '₹87,000', caption: 'Reconciled before tax' },
  { team: 'Accounts', label: 'Payment Tracking', title: 'Follow up on the balance', detail: 'Accounts records a ₹60,000 payment against the ₹87,000 invoice. The remaining amount stays visible for follow-up.', amount: '₹27,000', caption: 'Outstanding balance' },
];

export function OrderStory() {
  const { ref, inView } = useInView<HTMLDivElement>(false);
  const [index, setIndex] = useState(0);
  const [running, setRunning] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const stage = stages[index];

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stop = () => { if (motion.matches) setRunning(false); };
    motion.addEventListener('change', stop);
    return () => motion.removeEventListener('change', stop);
  }, []);

  useEffect(() => {
    if (!running || !inView) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setIndex(i => (i + 1) % stages.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [running, inView]);

  function togglePlayback() {
    // The toolbar can be visible while the factory floor is still below the fold.
    if (!running) ref.current?.scrollIntoView({ block: 'center', behavior: 'instant' });
    setRunning(!running);
  }

  function select(i: number) {
    setRunning(false);
    setIndex((i + stages.length) % stages.length);
  }

  return (
    <section className="lp-wrap rc-showcase" aria-labelledby="story-title">
      <h2 id="story-title">From Quotation to Payment. Every Detail Connected.</h2>
      <p className="lp-mut rc-intro">RevCheck brings quotations, purchase orders, order verification, commercial changes, invoices, and payment tracking together into one connected workflow – helping manufacturers maintain accuracy and prevent revenue leakage.</p>
      <div ref={ref} className="rc-story" data-running={running && inView}>
        <div className="rc-story-bar">
          <span>Sample order · Machined flanges</span>
          <div>
            <button type="button" aria-label="Previous stage" onClick={() => select(index - 1)}><ChevronLeft /></button>
            <button type="button" aria-label={running ? 'Pause story' : 'Play story'} onClick={togglePlayback}>{running ? <Pause /> : <Play />}</button>
            <button type="button" aria-label="Next stage" onClick={() => select(index + 1)}><ChevronRight /></button>
          </div>
        </div>
        <div className="rc-floor" data-step={index}>
          <Signals step={index} active={running && inView} />
          {stages.map(({ label, team }, i) => (
            <button type="button" key={label} className="rc-station" data-station={i}
              aria-label={`${i + 1}. ${label}, ${team}`} aria-pressed={index === i}
              title={stages[i].title} onClick={() => select(i)}>
              <Station step={i} />
              <span><b>{i + 1}</b>{label}</span>
              <small>{team}</small>
            </button>
          ))}
        </div>
        <div aria-live={running ? 'off' : 'polite'} aria-atomic="true">
          <div className="rc-scene" key={index}>
            <div>
              <small>{stage.team} · {stage.label}</small>
              <h3>{stage.title}</h3>
              <p className="lp-mut">{stage.detail}</p>
            </div>
            <div className="rc-value">
              <strong>{stage.amount}</strong>
              {stage.caption}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

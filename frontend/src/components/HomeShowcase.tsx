/// <reference types="vite/client" />
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, ChevronLeft, ChevronRight, CircleAlert, ClipboardList, FileText,
  GitPullRequestArrow, Pause, Play, Receipt, ScanLine, Wallet,
} from 'lucide-react';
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
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <section className="lp-wrap rc-showcase rc-video" aria-labelledby="demo-title">
      <div>
        <h2 id="demo-title">See RevCheck in Action</h2>
        <p className="lp-mut">Follow a machined part from quotation to invoice. See how your team can catch a lower PO price and bill for a new finish.</p>
        <Link className="lp-btn" to="/login">Explore the live app <ArrowRight size={16} /></Link>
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
  { icon: FileText, label: 'Quotation', title: 'Start with the agreed price', detail: 'The customer accepts a quote for 500 machined flanges at ₹150 each. This version becomes the reference for the order.', amount: '₹75,000', caption: 'Accepted quotation' },
  { icon: ClipboardList, label: 'Purchase order', title: 'Read the customer’s PO', detail: 'The purchase order lists 500 flanges at ₹135 each. Review the extracted part number, quantity and rate against the original document.', amount: '₹67,500', caption: 'Customer order' },
  { icon: ScanLine, label: 'Order verification', title: 'Compare each line', detail: 'RevCheck matches the part to the accepted quote and checks both quantity and price. A missing unit or a different rate needs review.', amount: '500 / 500', caption: 'Ordered / quoted units' },
  { icon: CircleAlert, label: 'Discrepancy detection', title: 'Catch a ₹15 price gap', detail: 'The quantity matches, but the PO is ₹15 short per flange. Sales can ask for a correction before the shop starts work.', amount: '₹7,500', caption: 'Potential revenue leakage' },
  { icon: GitPullRequestArrow, label: 'Change management', title: 'Price the extra work', detail: 'The customer confirms the ₹150 rate and requests a new finish. Record the extra cost and track approval of the finishing charge.', amount: '+₹12,000', caption: 'Approved finishing charge' },
  { icon: Receipt, label: 'Invoice reconciliation', title: 'Check the final invoice', detail: 'Finance checks that the invoice includes both the ₹75,000 order and the approved ₹12,000 finish. A missing charge can be followed up.', amount: '₹87,000', caption: 'Reconciled before tax' },
  { icon: Wallet, label: 'Payment tracking', title: 'Follow the balance to zero', detail: 'Record a ₹60,000 payment against the ₹87,000 invoice. Finance can see what remains outstanding and follow up with the customer.', amount: '₹27,000', caption: 'Remaining balance' },
];

export function OrderStory() {
  const { ref, inView } = useInView<HTMLDivElement>(false);
  const [index, setIndex] = useState(0);
  const [running, setRunning] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const stage = stages[index];

  useEffect(() => {
    if (!running || !inView) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setIndex(i => (i + 1) % stages.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [running, inView]);

  function select(i: number) {
    setRunning(false);
    setIndex((i + stages.length) % stages.length);
  }

  return (
    <section className="lp-wrap rc-showcase" aria-labelledby="story-title">
      <h2 id="story-title">Where does the margin go?</h2>
      <div ref={ref} className="rc-story" data-running={running && inView}>
        <div className="rc-story-bar">
          <span>Sample order · Machined flanges</span>
          <div>
            <button type="button" aria-label="Previous stage" onClick={() => select(index - 1)}><ChevronLeft /></button>
            <button type="button" aria-label={running ? 'Pause story' : 'Play story'} onClick={() => setRunning(!running)}>{running ? <Pause /> : <Play />}</button>
            <button type="button" aria-label="Next stage" onClick={() => select(index + 1)}><ChevronRight /></button>
          </div>
        </div>
        <div className="rc-stages">
          {stages.map(({ icon: Icon, label }, i) => (
            <button type="button" key={label} aria-pressed={index === i} data-passed={index > i} onClick={() => select(i)}>
              <span><Icon size={21} /></span>{label}
            </button>
          ))}
        </div>
        <div aria-live={running ? 'off' : 'polite'} aria-atomic="true">
          <div className="rc-scene" key={index}>
            <div>
              <small>0{index + 1} / 07 · {stage.label}</small>
              <h3>{stage.title}</h3>
              <p className="lp-mut">{stage.detail}</p>
            </div>
            <div className="rc-value">
              <stage.icon size={30} aria-hidden="true" />
              <strong>{stage.amount}</strong>
              {stage.caption}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

import { useState } from 'react';
import { ArrowRight, ScanLine } from 'lucide-react';
import { reviewChange } from '../lib/changeReview';

const examples = [
  ['Drawing', 'The revised drawing calls for a tighter bore tolerance and a zinc coating.'],
  ['Delivery', 'Please expedite shipment and move the delivery date forward.'],
  ['Price', 'Reduce the unit rate for the larger quantity.'],
  ['Invoice', 'The final invoice is missing an approved freight charge.'],
];

export function ReviewHint({ text }: { text: string }) {
  const result = reviewChange(text);
  return <div role="status" className="review-result">
    {result ? <>
      <strong><ScanLine aria-hidden size={19}/> Suggested review · {result.name}</strong>
      <p>{result.check}</p>
      <small>Matched terms · {result.evidence.slice(0, 6).join(', ')}</small>
    </> : <p>No clear match. Describe one change in English, including the affected item and what changed. Ask your team to review it manually.</p>}
  </div>;
}

export function ChangeReview() {
  const [note, setNote] = useState(examples[0][1]);
  const [submitted, setSubmitted] = useState('');
  function edit(value: string) { setNote(value); setSubmitted(''); }
  return <section className="lp-wrap review-lab" id="change-review" aria-labelledby="review-title">
    <div>
      <span className="review-mark"><ScanLine aria-hidden/> AI change review</span>
      <h2 id="review-title">Who needs to see this change?</h2>
      <p className="lp-mut">A revised drawing and a late invoice need different reviewers. Try an English change note to see which team could check it first.</p>
      <p className="lp-mut">A small classifier trained on example phrases runs in your browser. It can miss context or negation. Your team makes the decision.</p>
    </div>
    <form onSubmit={e => { e.preventDefault(); setSubmitted(note.trim()); }}>
      <label htmlFor="change-note">Customer note</label>
      <div className="review-samples">{examples.map(([label, value]) =>
        <button type="button" key={label} aria-pressed={value === note} onClick={() => edit(value)}>{label}</button>)}</div>
      <textarea id="change-note" rows={3} maxLength={1500} value={note} onChange={e => edit(e.target.value)}/>
      <button className="lp-btn" type="submit" disabled={!note.trim()}>Suggest reviewer <ArrowRight size={17}/></button>
      {submitted && <ReviewHint text={submitted}/>}
    </form>
  </section>;
}

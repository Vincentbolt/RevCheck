import { useState } from 'react';
import { ReviewHint } from './ChangeReview';
import { profileFor } from '../lib/industries';

export default function OrderReview({ industry }: { industry?: string }) {
  const [note, setNote] = useState('');
  const [reviewed, setReviewed] = useState('');
  const profile = profileFor(industry);
  return <details className="mb-4 rounded-lg border border-slate-500/25 px-4 py-3 text-sm">
    <summary className="cursor-pointer font-medium">AI review of customer instructions</summary>
    <p className="my-2 text-xs text-slate-400">Paste an English note to suggest reviewers. Runs locally. Nothing is saved or approved.</p>
    <textarea aria-label="Instructions for review" className="w-full rounded border border-slate-500/40 bg-transparent p-2" rows={3}
      maxLength={1500} placeholder={profile.example} value={note} onChange={e => { setNote(e.target.value); setReviewed(''); }} />
    <button className="mt-2 font-medium underline disabled:opacity-40" type="button" disabled={!note.trim()} onClick={() => setReviewed(note)}>Suggest reviewers</button>
    {reviewed && <div className="mt-2 space-y-3">
      {reviewed.split(/[;.!?\n]+/).map(s => s.trim()).filter(Boolean).map((text, i) =>
        <div key={i} className="break-words"><p>{text}</p><ReviewHint text={text} /></div>)}
      <p>{profile.check}</p>
    </div>}
  </details>;
}

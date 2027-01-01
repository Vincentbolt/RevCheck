// Small English multinomial naive Bayes model. Train once, entirely in memory,
// on authored examples. Never include submitted notes in training or storage.
const teams = [
  { name: 'Engineering', check: 'Compare the drawing revision, material and tolerances with the accepted quote before releasing work.',
    examples: ['Revised artwork and board grade', 'Fabric weight and tech pack revision', 'Copper conductors voltage rating specification', 'OEM part revision tooling specification', 'Change material grade to stainless steel', 'Revised drawing with tighter bore tolerance', 'New finish and additional zinc coating', 'Update dimensions and hole diameter', 'Replace aluminum with aluminium alloy', 'Add plating and surface treatment', 'Revise machining specification and thickness'] },
  { name: 'Planning', check: 'Confirm available capacity, stock and freight cost before promising a new delivery date.',
    examples: ['Move delivery date forward', 'Expedite shipment by Friday', 'Split dispatch into two batches', 'Rush order needs earlier shipping', 'Delay delivery until next month', 'Shorten lead time for urgent production', 'Ship remaining units next week'] },
  { name: 'Commercial', check: 'Check the accepted unit rate and quantity, then record any price difference for approval.',
    examples: ['Reduce unit price for larger quantity', 'Increase order quantity from 100 to 200 units', 'Apply discount to selling price', 'Revise quote and unit rate', 'Request additional pieces at original cost', 'Lower quoted rate per piece', 'Change volume and pricing'] },
  { name: 'Finance', check: 'Match invoice lines to approved work and confirm payment terms before billing.',
    examples: ['Invoice missing approved charge', 'Extend payment terms to sixty days', 'Billing amount excludes freight', 'Issue credit note for overcharge', 'Payment due after invoice date', 'Reconcile outstanding balance and tax', 'Add unbilled work to final invoice'] },
];
const stop = new Set('the and for from into with next new change add update after until order please revise'.split(' '));
const words = (text: string) => (text.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter(w => !stop.has(w));
const vocabulary = new Set<string>();
const model = teams.map(({name, check, examples}) => {
  const counts = new Map<string, number>();
  const terms = words(examples.join(' '));
  for (const word of terms) {
    vocabulary.add(word);
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return { name, check, counts, total: terms.length };
});

export function reviewChange(text: string) {
  if (/\b(no|not|never|without|cancel|ignore|unless|unchanged|don['’]t)\b/i.test(text)) return null;
  const tokens = [...new Set(words(text.slice(0, 1500)))].filter(w => vocabulary.has(w));
  if (tokens.length < 2) return null;
  const [best, second] = model.map(team => ({
    team,
    score: tokens.reduce((sum, w) => sum + Math.log(((team.counts.get(w) ?? 0) + 1) /
      (team.total + vocabulary.size)), 0),
  })).sort((a,b) => b.score - a.score);
  const evidence = tokens.filter(w => best.team.counts.has(w));
  // Abstain on weak evidence or competing topics. This never approves a change.
  if (evidence.length < 2 || best.score - second.score < Math.log(2)) return null;
  return { name: best.team.name, check: best.team.check, evidence };
}

// Existing orders keep their canonical fields. Only the labels and starting view change.
export const profiles = {
  PRECISION_MANUFACTURING: {
    document: 'Drawing number', tolerance: 'Tolerances', finish: 'Finish',
    name: 'Precision engineering', product: 'Products', part: 'Part number', grade: 'Material grade', revision: 'Drawing revision',
    report: 'margin-deterioration', insight: 'Review margin changes', check: 'Compare the drawing and finish before releasing work.',
    example: 'The drawing revision adds a tighter bore tolerance.',
  },
  AUTOMOTIVE_COMPONENTS: {
    document: 'OEM drawing', tolerance: 'Fit tolerances', finish: 'Surface treatment',
    name: 'Automotive components', product: 'Components', part: 'OEM part number', grade: 'Material grade', revision: 'Part revision',
    report: 'customer-revisions', insight: 'Check customer revisions', check: 'Match the OEM part revision and quantity before dispatch.',
    example: 'The OEM changed the part revision and tooling specification.',
  },
  ELECTRICAL_COMPONENTS: {
    document: 'Specification ID', tolerance: 'Rating tolerance', finish: 'Coating',
    name: 'Electrical equipment', product: 'Equipment', part: 'Model number', grade: 'Conductor grade', revision: 'Specification revision',
    report: 'technical-discrepancies', insight: 'Review specification gaps', check: 'Confirm the model and conductor grade against the quoted specification.',
    example: 'The revised specification requires copper conductors and a new voltage rating.',
  },
  PACKAGING_MANUFACTURERS: {
    document: 'Artwork ID', tolerance: 'Die-cut tolerances', finish: 'Print finish',
    name: 'Packaging', product: 'Pack formats', part: 'Pack SKU', grade: 'Board grade', revision: 'Artwork revision',
    report: 'pending-changes', insight: 'Review pending changes', check: 'Check artwork and board changes for extra print or tooling costs.',
    example: 'The buyer requested revised artwork and a heavier board grade.',
  },
  TEXTILE_EXPORTERS: {
    document: 'Tech pack ID', tolerance: 'Size tolerance', finish: 'Fabric finish',
    name: 'Apparel & textile exports', product: 'Styles', part: 'Style code', grade: 'Fabric grade', revision: 'Tech pack revision',
    report: 'commercial-discrepancies', insight: 'Check rates and quantities', check: 'Verify the style, fabric and order quantity before cutting.',
    example: 'The buyer changed fabric weight and the tech pack revision.',
  },
};
export const INDUSTRIES: [string, string][] = Object.entries(profiles).map(([code, p]) => [code, p.name]);
const legacy: Record<string, string> = {
  METAL_FABRICATION: 'Metal fabrication', INDUSTRIAL_MACHINERY: 'Industrial machinery',
  ELECTRONICS_MANUFACTURING: 'Electronics manufacturing', INDUSTRIAL_DISTRIBUTION: 'Industrial distribution',
  FURNITURE_MANUFACTURING: 'Furniture manufacturing',
};
export function choices(current?: string) {
  return current && !Object.hasOwn(profiles, current)
    ? [...INDUSTRIES, [current, legacy[current] ?? current]] : INDUSTRIES;
}
export function profileFor(code?: string | null) {
  if (code && Object.hasOwn(profiles, code)) return profiles[code as keyof typeof profiles];
  return { ...profiles.PRECISION_MANUFACTURING, name: (code && legacy[code]) || 'Order overview', report: 'executive-summary', insight: 'Executive summary' };
}

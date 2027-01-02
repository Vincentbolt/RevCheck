import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { INDUSTRIES, choices, profileFor } from '../src/lib/industries';
import { PLANS, cyclePrice, professional } from '../src/lib/plans';
import { reviewChange } from '../src/lib/changeReview';

describe('Industry and subscription contract', () => {
  it('matches the database catalogue and exact annual prices', () => {
    const sql = readFileSync('../backend/src/main/resources/db/migration/V8__industry_plans.sql', 'utf8');
    expect(professional.inr).toBe(2700);
    expect(PLANS.map(p => cyclePrice(p.inr, true))).toEqual([0,13770,27540,68850,0]);
    for (const p of PLANS.slice(0, 4)) {
      const statement = sql.split(';').find(row => row.includes("WHERE code = '" + p.code + "'"));
      expect(statement).toContain(`price_inr = ${p.inr}, price_usd = ${p.usd}, max_users = ${p.seats}`);
      expect(JSON.parse(statement!.split("features = '")[1].split("'::jsonb")[0])).toEqual(p.features);
    }
  });
  it('offers five workspaces and preserves existing industry codes', () => {
    expect(INDUSTRIES).toHaveLength(5);
    expect(choices('METAL_FABRICATION')).toContainEqual(['METAL_FABRICATION', 'Metal fabrication']);
    expect(new Set(INDUSTRIES.map(([id]) => profileFor(id).report)).size).toBe(5);
  });
  it.each(INDUSTRIES)('routes %s notes locally', code => {
    const example = profileFor(code).example;
    expect(reviewChange(example)?.name).toBe('Engineering');
    expect(reviewChange('Do not ' + example)).toBeNull();
  });
});

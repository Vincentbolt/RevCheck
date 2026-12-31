import { describe, expect, it } from 'vitest';
import { fmtMoney, fmtPct, fmtNum, humanize, statusClass, severityRank, titleCaseRole } from '../src/lib/format';

describe('format helpers', () => {
  it('formats money in the organisation currency with Indian digit grouping', () => {
    expect(fmtMoney(1500000, 'INR')).toBe('₹15,00,000');
    expect(fmtMoney('250000.5', 'USD')).toBe('$250,001');
    expect(fmtMoney(null)).toBe('—');
    expect(fmtMoney('abc')).toBe('—');
  });
  it('formats percentages and numbers without floating point noise', () => {
    expect(fmtPct(26.6667)).toBe('26.67%');
    expect(fmtNum(1234.5678, 2)).toBe('1,234.57');
    expect(fmtNum(undefined)).toBe('—');
  });
  it('humanises enum codes for display', () => {
    expect(humanize('PENDING_INTERNAL_APPROVAL')).toBe('Pending internal approval');
    expect(humanize(null)).toBe('—');
    expect(titleCaseRole('SALES_MANAGER')).toBe('Sales Manager');
  });
  it('maps every status and severity to a tinted chip style', () => {
    expect(statusClass('CRITICAL')).toContain('rose');
    expect(statusClass('VERIFIED')).toContain('violet');
    expect(statusClass('UNKNOWN_STATUS')).toContain('slate');
    expect(severityRank.CRITICAL).toBeLessThan(severityRank.INFORMATION);
  });
});

import { describe, expect, it } from 'vitest';
import { budgetProgress } from '../src';

describe('budgetProgress', () => {
  it('ok below the warning threshold', () => {
    const progress = budgetProgress(7999, 10000);
    expect(progress.status).toBe('ok');
    expect(progress.remainingMinor).toBe(2001);
  });
  it('warns exactly at 80% (exact comparison, not rounded)', () => {
    expect(budgetProgress(8000, 10000).status).toBe('warning');

    const progress = budgetProgress(79996, 100000);
    expect(progress.usedBasisPoints).toBe(8000);
    expect(progress.status).toBe('ok');
  });
  it('exactly 100% is warning, not over; above is over with negative remaining', () => {
    expect(budgetProgress(10000, 10000).status).toBe('warning');
    const over = budgetProgress(10001, 10000);
    expect(over.status).toBe('over');
    expect(over.remainingMinor).toBe(-1);
  });
  it('handles zero spending', () => {
    const progress = budgetProgress(0, 5000);
    expect(progress.status).toBe('ok');
    expect(progress.usedBasisPoints).toBe(0);
  });
  it('rejects a zero/negative budget and negative spending', () => {
    expect(() => budgetProgress(0, 0)).toThrow();
    expect(() => budgetProgress(0, -5)).toThrow();
    expect(() => budgetProgress(-1, 100)).toThrow();
  });
});

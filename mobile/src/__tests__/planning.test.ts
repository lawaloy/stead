import { planningIssues, statusCopy } from '../lib/planning';

describe('planning copy helpers', () => {
  it('asks for a same-day balance check when the cutoff is stale', () => {
    expect(planningIssues([], '2001-01-01')).toEqual([
      'Check the closing balances for today before trying a plan.',
    ]);
    expect(planningIssues(['Missing transfer'], null)).toEqual([
      'Missing transfer',
    ]);
    expect(planningIssues([], new Date().toISOString().slice(0, 10))).toEqual(
      [],
    );
  });

  it('uses plain status words', () => {
    expect(statusCopy('stable')).toBe('On track');
    expect(statusCopy('warning')).toBe('Needs a closer look');
    expect(statusCopy('critical')).toBe('At risk');
  });
});

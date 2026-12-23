import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 15 October dates', () => {
  it('accepts 15 October instead of fingerprinting it onto November', () => {
    // Distinct from 31-JAN / 31-MAR / 31-MAY / 31-JUL / 31-AUG / 31-DEC
    // (those 31-day last days are already locked) and from 31-APR / 31-JUN /
    // 31-SEP (30-day overflow). October is the remaining 31-day month: it
    // has no last-day lock, so MONTHS["oct"] and the Date.UTC month index
    // are untested. Date.UTC(2026, 10, 15) is 15 November (month 10 is
    // November, which has 30 days so day 31 would be 1 December; day 15
    // stays in November). Copying a 0-based skip that treats October as
    // month 10 would fingerprint mid-month Access/GTBank/Kuda inflows onto
    // November. Date.UTC(2026, 9, 15) is 15 October.
    expect(parseBankDate('15-OCT-26', ['dd-mmm-yy'])).toBe('2026-10-15');
    expect(parseBankDate('15-Oct-2026', ['dd-mmm-yyyy'])).toBe('2026-10-15');
    expect(parseBankDate('15/10/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-10-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-OCT-26,15-OCT-26,October inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-10-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Oct-2026,REF1,15-Oct-2026,,5.00,1.00,October inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-10-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/10/26 10:15:00,5.00,,October inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-10-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

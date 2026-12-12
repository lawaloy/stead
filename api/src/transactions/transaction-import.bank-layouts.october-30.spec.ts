import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 30 October dates', () => {
  it('accepts 30 October instead of fingerprinting it onto November', () => {
    // Distinct from 15-OCT (mid-month; Date.UTC(2026, 10, 15) stays 15
    // November) and from 31-OCT (October's last day; Date.UTC(2026, 10, 31)
    // is 1 December because November has 30 days). A last-day lock can
    // still look like December overflow rather than a 30 October miss.
    // Date.UTC(2026, 10, 30) is 30 November, a valid calendar day: copying
    // a 0-based skip that treats October as month 10 fingerprints 30
    // October Access/GTBank/Kuda inflows onto November with no overflow.
    // Date.UTC(2026, 9, 30) is 30 October. Distinct from 30-APR / 30-JUN /
    // 30-SEP / 30-NOV (those months' last days) and from 30-MAY (the other
    // 31-day month whose day-30 lock is already in place).
    expect(parseBankDate('30-OCT-26', ['dd-mmm-yy'])).toBe('2026-10-30');
    expect(parseBankDate('30-Oct-2026', ['dd-mmm-yyyy'])).toBe('2026-10-30');
    expect(parseBankDate('30/10/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-10-30',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '30-OCT-26,30-OCT-26,October inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-10-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '30-Oct-2026,REF1,30-Oct-2026,,5.00,1.00,October inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-10-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '30/10/26 10:15:00,5.00,,October inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-10-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

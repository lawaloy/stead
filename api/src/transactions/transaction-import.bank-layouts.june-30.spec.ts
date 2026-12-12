import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 30 June dates', () => {
  it('accepts 30 June instead of fingerprinting it onto July', () => {
    // Distinct from 15-JUN (mid-month; Date.UTC(2026, 6, 15) stays 15 July),
    // from 31-JUN (overflow reject), and from 30-APR / 30-SEP / 30-NOV
    // (those 30-day last days are already locked). June is the remaining
    // 30-day month: it has no last-day lock. Date.UTC(2026, 6, 30) is 30
    // July (month 6 is July), so a 1-based month index fingerprints
    // month-end Access/GTBank/Kuda inflows onto July. Date.UTC(2026, 5, 30)
    // is 30 June.
    expect(parseBankDate('30-JUN-26', ['dd-mmm-yy'])).toBe('2026-06-30');
    expect(parseBankDate('30-Jun-2026', ['dd-mmm-yyyy'])).toBe('2026-06-30');
    expect(parseBankDate('30/06/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-06-30',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '30-JUN-26,30-JUN-26,Month-end inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-06-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '30-Jun-2026,REF1,30-Jun-2026,,5.00,1.00,Month-end inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-06-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '30/06/26 10:15:00,5.00,,Month-end inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-06-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

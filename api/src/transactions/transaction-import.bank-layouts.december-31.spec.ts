import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 31 December dates', () => {
  it('accepts 31 December instead of overflowing into the next year', () => {
    // Distinct from 31-JAN (year start; a 0-based month mix-up stays in 2026)
    // and from 31-JUL (mid-year). December has 31 days. Date.UTC(2026, 12, 31)
    // is 31 January 2027, which would drop New Year's Eve inflows or
    // fingerprint them onto next year. Treating December as a 30-day month
    // would also reject 31-DEC.
    expect(parseBankDate('31-DEC-26', ['dd-mmm-yy'])).toBe('2026-12-31');
    expect(parseBankDate('31-Dec-2026', ['dd-mmm-yyyy'])).toBe('2026-12-31');
    expect(parseBankDate('31/12/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-12-31',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '31-DEC-26,31-DEC-26,Year-end inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-12-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '31-Dec-2026,REF1,31-Dec-2026,,5.00,1.00,Year-end inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-12-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '31/12/26 10:15:00,5.00,,Year-end inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-12-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

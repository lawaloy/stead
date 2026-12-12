import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 31 October dates', () => {
  it('accepts 31 October instead of overflowing it onto December', () => {
    // Distinct from 15-OCT (mid-month; Date.UTC(2026, 10, 15) stays 15
    // November) and from 31-JAN / 31-MAR / 31-MAY / 31-JUL / 31-AUG /
    // 31-DEC (those 31-day last days are already locked). October is the
    // remaining 31-day month: it has no last-day lock. Date.UTC(2026, 10,
    // 31) is 1 December because November has 30 days, so a 1-based month
    // index fingerprints month-end Access/GTBank/Kuda inflows onto
    // December. Date.UTC(2026, 9, 31) is 31 October.
    expect(parseBankDate('31-OCT-26', ['dd-mmm-yy'])).toBe('2026-10-31');
    expect(parseBankDate('31-Oct-2026', ['dd-mmm-yyyy'])).toBe('2026-10-31');
    expect(parseBankDate('31/10/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-10-31',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '31-OCT-26,31-OCT-26,Month-end inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-10-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '31-Oct-2026,REF1,31-Oct-2026,,5.00,1.00,Month-end inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-10-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '31/10/26 10:15:00,5.00,,Month-end inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-10-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 30 September dates', () => {
  it('accepts 30 September instead of fingerprinting it onto October', () => {
    // Distinct from 31-SEP (overflow reject), 30-APR / 30-NOV (last days of
    // other 30-day months), and 15-JUN (mid-month of a 30-day month).
    // September has 30 days and no successful in-month lock: 31-SEP only
    // proves day 31 is rejected, so MONTHS["sep"] and the Date.UTC month
    // index are untested for a valid September day. Date.UTC(2026, 9, 30)
    // is 30 October (month 9 is October). Copying a 0-based skip that treats
    // September as month 9 would fingerprint month-end Access/GTBank/Kuda
    // inflows onto October. Date.UTC(2026, 8, 30) is 30 September.
    expect(parseBankDate('30-SEP-26', ['dd-mmm-yy'])).toBe('2026-09-30');
    expect(parseBankDate('30-Sep-2026', ['dd-mmm-yyyy'])).toBe('2026-09-30');
    expect(parseBankDate('30/09/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-09-30',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '30-SEP-26,30-SEP-26,Month-end inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-09-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '30-Sep-2026,REF1,30-Sep-2026,,5.00,1.00,Month-end inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-09-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '30/09/26 10:15:00,5.00,,Month-end inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-09-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

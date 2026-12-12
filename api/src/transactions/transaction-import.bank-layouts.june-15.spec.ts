import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 15 June dates', () => {
  it('accepts 15 June instead of fingerprinting it onto July', () => {
    // Distinct from 15-OCT (31-day mid-month lock), 30-APR / 30-NOV (30-day
    // last days), and 31-JUN (overflow reject). June has 30 days and no
    // successful in-month lock: 31-JUN only proves day 31 is rejected, so
    // MONTHS["jun"] and the Date.UTC month index are untested for a valid
    // June day. Date.UTC(2026, 6, 15) is 15 July (month 6 is July). Copying
    // a 0-based skip that treats June as month 6 would fingerprint mid-month
    // Access/GTBank/Kuda inflows onto July. Date.UTC(2026, 5, 15) is 15 June.
    expect(parseBankDate('15-JUN-26', ['dd-mmm-yy'])).toBe('2026-06-15');
    expect(parseBankDate('15-Jun-2026', ['dd-mmm-yyyy'])).toBe('2026-06-15');
    expect(parseBankDate('15/06/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-06-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JUN-26,15-JUN-26,June inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-06-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jun-2026,REF1,15-Jun-2026,,5.00,1.00,June inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-06-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/06/26 10:15:00,5.00,,June inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-06-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

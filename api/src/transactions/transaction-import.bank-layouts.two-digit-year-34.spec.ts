import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 34', () => {
  it('maps yy=34 to 2034 instead of 1934, while a four-digit 1934 stays 1934', () => {
    // Distinct from yy=33 (2033 vs Calendar.TwoDigitYearMax=2032 first
    // 19xx year) and from yy=32 (2032 vs Calendar.TwoDigitYearMax=2031
    // first 19xx year). Calendar.TwoDigitYearMax=2033 (three years as
    // the window max) maps 00–33 → 2000–2033 and 34–99 → 1934–1999.
    // Year 33 still lands in 2033 there, so it cannot lock the 1934
    // pivot. Year 34 is the first year that window sends into 19xx.
    // Access/Kuda 15-JAN-34 would fingerprint a current statement row
    // onto 1934. GTBank four-digit years must not pick up the 2000
    // offset.
    expect(parseBankDate('15-JAN-34', ['dd-mmm-yy'])).toBe('2034-01-15');
    expect(parseBankDate('15-Jan-1934', ['dd-mmm-yyyy'])).toBe('1934-01-15');
    expect(parseBankDate('15/01/34 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2034-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-34,15-JAN-34,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2034-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1934,REF1,15-Jan-1934,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1934-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/34 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2034-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

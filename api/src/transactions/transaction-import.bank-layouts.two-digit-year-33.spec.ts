import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 33', () => {
  it('maps yy=33 to 2033 instead of 1933, while a four-digit 1933 stays 1933', () => {
    // Distinct from yy=32 (2032 vs Calendar.TwoDigitYearMax=2031 first
    // 19xx year) and from yy=36 (2036 vs a 1936–2035 overflow window's
    // first 19xx year). Calendar.TwoDigitYearMax=2032 (two years as the
    // window max) maps 00–32 → 2000–2032 and 33–99 → 1933–1999. Year 32
    // still lands in 2032 there, so it cannot lock the 1933 pivot. Year
    // 33 is the first year that window sends into 19xx. Access/Kuda
    // 15-JAN-33 would fingerprint a current statement row onto 1933.
    // GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-33', ['dd-mmm-yy'])).toBe('2033-01-15');
    expect(parseBankDate('15-Jan-1933', ['dd-mmm-yyyy'])).toBe('1933-01-15');
    expect(parseBankDate('15/01/33 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2033-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-33,15-JAN-33,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2033-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1933,REF1,15-Jan-1933,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1933-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/33 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2033-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

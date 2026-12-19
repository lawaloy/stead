import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 31', () => {
  it('maps yy=31 to 2031 instead of 1931, while a four-digit 1931 stays 1931', () => {
    // Distinct from yy=30 (2030 vs the Windows 1930–2029 window's first
    // 19xx year) and from yy=32 (2032 vs Calendar.TwoDigitYearMax=2031
    // first 19xx year). Calendar.TwoDigitYearMax=2030 (next year as the
    // window max) maps 00–30 → 2000–2030 and 31–99 → 1931–1999. Year 30
    // still lands in 2030 there, so it cannot lock the 1931 pivot. Year
    // 31 is the first year that window sends into 19xx. Access/Kuda
    // 15-JAN-31 would fingerprint a current statement row onto 1931.
    // GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-31', ['dd-mmm-yy'])).toBe('2031-01-15');
    expect(parseBankDate('15-Jan-1931', ['dd-mmm-yyyy'])).toBe('1931-01-15');
    expect(parseBankDate('15/01/31 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2031-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-31,15-JAN-31,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2031-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1931,REF1,15-Jan-1931,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1931-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/31 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2031-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

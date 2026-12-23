import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 28', () => {
  it('maps yy=28 to 2028 instead of 1928, while a four-digit 1928 stays 1928', () => {
    // Distinct from yy=27 (2027 vs Calendar.TwoDigitYearMax=2026 first
    // 19xx year) and from yy=29 (2029 vs the Windows 1930–2029 window's
    // last 20xx year). Calendar.TwoDigitYearMax=2027 (next year as the
    // window max) maps 00–27 → 2000–2027 and 28–99 → 1928–1999. Year 27
    // still lands in 2027 there, so it cannot lock the 1928 pivot. Year
    // 28 is the first year that window sends into 19xx. Access/Kuda
    // 15-JAN-28 would fingerprint a current statement row onto 1928.
    // GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-28', ['dd-mmm-yy'])).toBe('2028-01-15');
    expect(parseBankDate('15-Jan-1928', ['dd-mmm-yyyy'])).toBe('1928-01-15');
    expect(parseBankDate('15/01/28 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2028-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-28,15-JAN-28,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2028-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1928,REF1,15-Jan-1928,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1928-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/28 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2028-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

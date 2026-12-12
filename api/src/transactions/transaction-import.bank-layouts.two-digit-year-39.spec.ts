import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 39', () => {
  it('maps yy=39 to 2039 instead of 1939, while a four-digit 1939 stays 1939', () => {
    // Distinct from yy=38 (2038 vs the 1938–2037 Y2038 window's first
    // 19xx year) and from yy=30 (2030 vs the Windows 1930–2029 window's
    // first 19xx year). IBM COBOL and Calendar.TwoDigitYearMax=2039 map
    // 00–39 → 2000–2039 and 40–99 → 1940–1999. Year 39 is the last 20xx
    // year of that window. Year 38 still lands in 2038 there (already
    // locked). An off-by-one `yy >= 39` (instead of `>= 40`) would send
    // 39 into 1939 and fingerprint a current statement row onto 1939.
    // Distinct from yy=46 (ICU/CLDR 1946–2045) and yy=79 (Windows/COM
    // 1980–2079 last 20xx). GTBank four-digit years must not pick up the
    // 2000 offset.
    expect(parseBankDate('15-JAN-39', ['dd-mmm-yy'])).toBe('2039-01-15');
    expect(parseBankDate('15-Jan-1939', ['dd-mmm-yyyy'])).toBe('1939-01-15');
    expect(parseBankDate('15/01/39 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2039-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-39,15-JAN-39,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2039-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1939,REF1,15-Jan-1939,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1939-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/39 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2039-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

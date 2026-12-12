import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 45', () => {
  it('maps yy=45 to 2045 instead of 1945, while a four-digit 1945 stays 1945', () => {
    // Distinct from yy=46 (2046 vs the ICU/CLDR 1946–2045 window's first
    // 19xx year) and from yy=39 (2039 vs IBM COBOL / TwoDigitYearMax=2039
    // last 20xx). ICU/CLDR's default two-digit year start is 80 years
    // before now. For 2026 that is 1946: a 1946–2045 window maps 00–45 →
    // 2000–2045 and 46–99 → 1946–1999. Year 45 is the last 20xx year of
    // that window. Year 46 still lands in 1946 there (already locked). An
    // off-by-one `yy >= 45` (instead of `>= 46`) would send 45 into 1945
    // and fingerprint a current statement row onto 1945. Distinct from
    // yy=49 (Excel 00–49 last 20xx) and yy=40 (IBM 1940–2039 first 19xx).
    // GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-45', ['dd-mmm-yy'])).toBe('2045-01-15');
    expect(parseBankDate('15-Jan-1945', ['dd-mmm-yyyy'])).toBe('1945-01-15');
    expect(parseBankDate('15/01/45 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2045-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-45,15-JAN-45,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2045-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1945,REF1,15-Jan-1945,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1945-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/45 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2045-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 40', () => {
  it('maps yy=40 to 2040 instead of 1940, while a four-digit 1940 stays 1940', () => {
    // Distinct from yy=38 (2038 vs the 1938–2037 Y2038 window's first
    // 19xx year) and from yy=30 (2030 vs the Windows 1930–2029 window's
    // first 19xx year). IBM COBOL / Calendar.TwoDigitYearMax=2039 uses a
    // 1940–2039 window: 00–39 → 2000–2039 and 40–99 → 1940–1999. Year 40
    // is the first year that window sends into 19xx. Year 38 still lands
    // in 2038 there, and year 30 still lands in 2030 (already locked). A
    // 40-only exception that still adds 1900 for 00–39 would fingerprint
    // a current statement row onto 1940. Distinct from yy=50 (2050 vs the
    // Excel 1950–2049 first 19xx year) and yy=80 (2080 vs COM 1980–2079).
    // GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-40', ['dd-mmm-yy'])).toBe('2040-01-15');
    expect(parseBankDate('15-Jan-1940', ['dd-mmm-yyyy'])).toBe('1940-01-15');
    expect(parseBankDate('15/01/40 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2040-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-40,15-JAN-40,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2040-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1940,REF1,15-Jan-1940,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1940-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/40 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2040-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

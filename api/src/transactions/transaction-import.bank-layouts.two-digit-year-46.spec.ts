import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 46', () => {
  it('maps yy=46 to 2046 instead of 1946, while a four-digit 1946 stays 1946', () => {
    // Distinct from yy=50 (2050 vs the SAP/Oracle/ASN.1 1950–2049 window's
    // first 19xx year) and from yy=49 (2049, that window's last 20xx year).
    // ICU/CLDR's default two-digit year start is 80 years before now. For
    // 2026 that is 1946: a 1946–2045 window maps 00–45 → 2000–2045 and
    // 46–99 → 1946–1999. Year 46 is the first year that window sends into
    // 19xx. Year 50 still lands in 1950 there (already locked), and year 38
    // still lands in 2038 (already locked). A 46-only exception that still
    // adds 2000 for 00–45 would fingerprint a current statement row onto
    // 1946. Distinct from yy=30 (Windows 1930–2029) and yy=00 (Excel
    // 1900/leap). GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-46', ['dd-mmm-yy'])).toBe('2046-01-15');
    expect(parseBankDate('15-Jan-1946', ['dd-mmm-yyyy'])).toBe('1946-01-15');
    expect(parseBankDate('15/01/46 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2046-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-46,15-JAN-46,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2046-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1946,REF1,15-Jan-1946,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1946-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/46 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2046-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

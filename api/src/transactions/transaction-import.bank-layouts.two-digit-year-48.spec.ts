import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 48', () => {
  it('maps yy=48 to 2048 instead of 1948, while a four-digit 1948 stays 1948', () => {
    // Distinct from yy=47 (2047 vs the 2028 ICU/Java 1948–2047 window's
    // last 20xx year) and from yy=49 (2049, Excel/Windows 00–49 last
    // 20xx). Java SimpleDateFormat's default 80-year window is 80 years
    // before now. For 2028 that is 1948: a 1948–2047 window maps 00–47 →
    // 2000–2047 and 48–99 → 1948–1999. Year 48 is the first year that
    // window sends into 19xx. Year 47 still lands in 2047 there (already
    // locked). An off-by-one `yy >= 48` (instead of `>= 49`) would send
    // 48 into 1948 and fingerprint a current statement row onto 1948.
    // Distinct from yy=46 (2026 ICU first 19xx) and yy=44 (FileMaker
    // 1944–2043 first 19xx). GTBank four-digit years must not pick up
    // the 2000 offset.
    expect(parseBankDate('15-JAN-48', ['dd-mmm-yy'])).toBe('2048-01-15');
    expect(parseBankDate('15-Jan-1948', ['dd-mmm-yyyy'])).toBe('1948-01-15');
    expect(parseBankDate('15/01/48 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2048-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-48,15-JAN-48,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2048-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1948,REF1,15-Jan-1948,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1948-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/48 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2048-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

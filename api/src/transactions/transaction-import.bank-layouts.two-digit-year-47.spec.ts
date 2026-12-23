import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 47', () => {
  it('maps yy=47 to 2047 instead of 1947, while a four-digit 1947 stays 1947', () => {
    // Distinct from yy=46 (2046 vs the 2026 ICU/CLDR 1946–2045 window's
    // first 19xx year) and from yy=49 (2049, Excel/Windows 00–49 last
    // 20xx). Java SimpleDateFormat's default 80-year window is 80 years
    // before now. For 2028 that is 1948: a 1948–2047 window maps 00–47 →
    // 2000–2047 and 48–99 → 1948–1999. Year 47 is the last 20xx year of
    // that later ICU window. Year 46 still lands in 1946 on the 2026
    // window (already locked). An off-by-one `yy >= 47` (instead of
    // `>= 48`) would send 47 into 1947 and fingerprint a current
    // statement row onto 1947. Distinct from yy=45 (2026 ICU last 20xx)
    // and yy=43 (FileMaker 1944–2043 last 20xx). GTBank four-digit years
    // must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-47', ['dd-mmm-yy'])).toBe('2047-01-15');
    expect(parseBankDate('15-Jan-1947', ['dd-mmm-yyyy'])).toBe('1947-01-15');
    expect(parseBankDate('15/01/47 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2047-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-47,15-JAN-47,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2047-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1947,REF1,15-Jan-1947,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1947-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/47 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2047-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

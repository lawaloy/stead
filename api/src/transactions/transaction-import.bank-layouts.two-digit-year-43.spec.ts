import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 43', () => {
  it('maps yy=43 to 2043 instead of 1943, while a four-digit 1943 stays 1943', () => {
    // Distinct from yy=44 (2044 vs FileMaker Pro / Claris 1944–2043's first
    // 19xx year) and from yy=41 (2041 vs Java GregorianCalendar
    // TwoDigitYearMax=2040's first 19xx year). FileMaker two-digit years
    // span 1944-01-01 through 2043-12-31: 00–43 → 2000–2043 and 44–99 →
    // 1944–1999. Year 43 is the last 20xx year of that window. Year 44
    // still lands in 1944 there (already locked). An off-by-one `yy >= 43`
    // (instead of `>= 44`) would send 43 into 1943 and fingerprint a
    // current statement row onto 1943. Distinct from yy=45 (ICU/CLDR
    // 1946–2045 last 20xx) and yy=39 (IBM 1940–2039 last 20xx). GTBank
    // four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-43', ['dd-mmm-yy'])).toBe('2043-01-15');
    expect(parseBankDate('15-Jan-1943', ['dd-mmm-yyyy'])).toBe('1943-01-15');
    expect(parseBankDate('15/01/43 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2043-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-43,15-JAN-43,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2043-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1943,REF1,15-Jan-1943,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1943-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/43 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2043-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

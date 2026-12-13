import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 44', () => {
  it('maps yy=44 to 2044 instead of 1944, while a four-digit 1944 stays 1944', () => {
    // Distinct from yy=41 (2041 vs Java GregorianCalendar
    // TwoDigitYearMax=2040's first 19xx year) and from yy=40 (2040 vs
    // IBM Calendar.TwoDigitYearMax=2039's first 19xx year). FileMaker
    // Pro / Claris two-digit years span 1944-01-01 through 2043-12-31:
    // 00–43 → 2000–2043 and 44–99 → 1944–1999. Year 44 is the first
    // year that window sends into 19xx. Year 41 still lands in 1941
    // there (already locked as Java's 2040 pivot), and year 40 still
    // lands in 1940 (already locked as IBM's 2039 pivot). Access/Kuda
    // 15-JAN-44 would fingerprint a current statement row onto 1944.
    // Distinct from yy=46 (ICU/CLDR 1946–2045) and yy=50 (Excel/Windows
    // 1950–2049). GTBank four-digit years must not pick up the 2000
    // offset.
    expect(parseBankDate('15-JAN-44', ['dd-mmm-yy'])).toBe('2044-01-15');
    expect(parseBankDate('15-Jan-1944', ['dd-mmm-yyyy'])).toBe('1944-01-15');
    expect(parseBankDate('15/01/44 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2044-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-44,15-JAN-44,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2044-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1944,REF1,15-Jan-1944,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1944-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/44 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2044-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

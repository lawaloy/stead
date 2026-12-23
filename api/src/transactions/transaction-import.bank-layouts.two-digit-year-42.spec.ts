import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 42', () => {
  it('maps yy=42 to 2042 instead of 1942, while a four-digit 1942 stays 1942', () => {
    // Distinct from yy=41 (2041 vs Java GregorianCalendar
    // TwoDigitYearMax=2040's first 19xx year) and from yy=43 (2043 vs
    // FileMaker Pro / Claris 1944–2043 last 20xx). Java
    // GregorianCalendar's default TwoDigitYearMax=2041 maps 00–41 →
    // 2000–2041 and 42–99 → 1942–1999. Year 41 still lands in 2041
    // there, so it cannot lock the 1942 pivot: it only locks Java's
    // 2040 window sending 41 into 1941. Year 42 is the first year that
    // 2041 window sends into 19xx. Access/Kuda 15-JAN-42 would
    // fingerprint a current statement row onto 1942. Distinct from
    // yy=40 (IBM 1940–2039 first 19xx) and yy=44 (FileMaker first
    // 19xx). GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-42', ['dd-mmm-yy'])).toBe('2042-01-15');
    expect(parseBankDate('15-Jan-1942', ['dd-mmm-yyyy'])).toBe('1942-01-15');
    expect(parseBankDate('15/01/42 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2042-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-42,15-JAN-42,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2042-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1942,REF1,15-Jan-1942,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1942-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/42 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2042-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

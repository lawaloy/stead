import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 41', () => {
  it('maps yy=41 to 2041 instead of 1941, while a four-digit 1941 stays 1941', () => {
    // Distinct from yy=40 (2040 vs the IBM 1940–2039 window's first 19xx
    // year) and from yy=50 (2050 vs the Excel/Windows 1950–2049 window's
    // first 19xx year). Java GregorianCalendar's default
    // TwoDigitYearMax=2040 maps 00–40 → 2000–2040 and 41–99 → 1941–1999.
    // Year 40 still lands in 2040 there, so it cannot lock the 1941
    // pivot: it only locks IBM's 40→1940. Year 41 is the first year that
    // window sends into 19xx. Access/Kuda 15-JAN-41 would fingerprint a
    // current statement row onto 1941. GTBank four-digit years must not
    // pick up the 2000 offset.
    expect(parseBankDate('15-JAN-41', ['dd-mmm-yy'])).toBe('2041-01-15');
    expect(parseBankDate('15-Jan-1941', ['dd-mmm-yyyy'])).toBe('1941-01-15');
    expect(parseBankDate('15/01/41 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2041-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-41,15-JAN-41,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2041-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1941,REF1,15-Jan-1941,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1941-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/41 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2041-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

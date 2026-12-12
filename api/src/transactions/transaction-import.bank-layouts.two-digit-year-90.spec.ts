import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 90', () => {
  it('maps yy=90 to 2090 instead of 1990, while a four-digit 1990 stays 1990', () => {
    // Distinct from yy=80 (2080 vs the 1980–2079 COM window's first 19xx
    // year) and from yy=99 (2099 vs a 1950–2049 pivot to 1999).
    // Windows/COM Calendar.TwoDigitYearMax=2089 maps 00–89 → 2000–2089
    // and 90–99 → 1990–1999. Year 80 still lands in 2080 under that
    // window, so it cannot lock the 1990 pivot. Year 90 is the first
    // year that window sends into 19xx: Access/Kuda 15-JAN-90 would
    // fingerprint a current statement row onto 1990. Excel 50–99 and
    // POSIX 69–99 also map 90→1990; year 50 only locks the Excel 1950
    // pivot, and year 80 only locks the 1980 COM start. GTBank four-digit
    // years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-90', ['dd-mmm-yy'])).toBe('2090-01-15');
    expect(parseBankDate('15-Jan-1990', ['dd-mmm-yyyy'])).toBe('1990-01-15');
    expect(parseBankDate('15/01/90 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2090-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-90,15-JAN-90,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2090-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1990,REF1,15-Jan-1990,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1990-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/90 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2090-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

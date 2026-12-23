import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 80', () => {
  it('maps yy=80 to 2080 instead of 1980, while a four-digit 1980 stays 1980', () => {
    // Distinct from yy=70 (2070 vs POSIX 1970) and yy=99 (2099 vs a
    // 1950–2049 pivot to 1999). Windows/COM Calendar.TwoDigitYearMax=2079
    // maps 00–79 → 2000–2079 and 80–99 → 1980–1999. Year 70 still lands in
    // 2070 under that window, so it cannot lock the 1980 pivot. Year 80 is
    // the first year that window sends into 19xx: Access/Kuda 15-JAN-80
    // would fingerprint a current statement row onto 1980. Excel 50–99 and
    // POSIX 69–99 also map 80→1980; year 50 only locks the Excel 1950
    // pivot, and year 69/70 only lock the POSIX start. GTBank four-digit
    // years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-80', ['dd-mmm-yy'])).toBe('2080-01-15');
    expect(parseBankDate('15-Jan-1980', ['dd-mmm-yyyy'])).toBe('1980-01-15');
    expect(parseBankDate('15/01/80 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2080-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-80,15-JAN-80,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2080-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1980,REF1,15-Jan-1980,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1980-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/80 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2080-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

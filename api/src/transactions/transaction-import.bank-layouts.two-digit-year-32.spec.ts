import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 32', () => {
  it('maps yy=32 to 2032 instead of 1932, while a four-digit 1932 stays 1932', () => {
    // Distinct from yy=30 (2030 vs the Windows 1930–2029 window's first
    // 19xx year) and from yy=36 (2036 vs a 1936–2035 overflow window's
    // first 19xx year). .NET Calendar.TwoDigitYearMax=2031 and Visual
    // FoxPro / dBASE SET CENTURY TO 1932 span 1932-01-01 through
    // 2031-12-31: 00–31 → 2000–2031 and 32–99 → 1932–1999. Year 31 still
    // lands in 2031 there, so it cannot lock the 1932 pivot. Year 32 is
    // the first year that window sends into 19xx. Access/Kuda 15-JAN-32
    // would fingerprint a current statement row onto 1932. GTBank
    // four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-32', ['dd-mmm-yy'])).toBe('2032-01-15');
    expect(parseBankDate('15-Jan-1932', ['dd-mmm-yyyy'])).toBe('1932-01-15');
    expect(parseBankDate('15/01/32 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2032-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-32,15-JAN-32,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2032-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1932,REF1,15-Jan-1932,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1932-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/32 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2032-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

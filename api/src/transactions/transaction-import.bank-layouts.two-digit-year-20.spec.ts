import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 20', () => {
  it('maps yy=20 to 2020 instead of 1920, while a four-digit 1920 stays 1920', () => {
    // Distinct from yy=00 (2000 vs Excel 1900), yy=30 (2030 vs the Windows
    // 1930–2029 window), yy=50 (2050 vs Excel 1950), yy=69/70 (POSIX
    // 1969/1970), yy=80 (Windows TwoDigitYearMax=2079), and yy=99 (2099 vs
    // a 1950–2049 pivot to 1999). IBM COBOL, older Java, and a 1920–2019
    // century window send 20–99 into 1920–1999. Year 20 is that pivot:
    // mapping it to 1920 would fingerprint a current statement row onto
    // 1920. Year 30 still lands in 2020 under 1920–2019, so it cannot lock
    // this window. GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-20', ['dd-mmm-yy'])).toBe('2020-01-15');
    expect(parseBankDate('15-Jan-1920', ['dd-mmm-yyyy'])).toBe('1920-01-15');
    expect(parseBankDate('15/01/20 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2020-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-20,15-JAN-20,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2020-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1920,REF1,15-Jan-1920,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1920-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/20 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2020-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 30', () => {
  it('maps yy=30 to 2030 instead of 1930, while a four-digit 1930 stays 1930', () => {
    // Distinct from yy=00 (2000 vs Excel 1900), yy=49 (2049, last year of the
    // Windows/Excel 00–49 window), yy=50 (2050 vs that window's 1950 pivot),
    // yy=69/70 (POSIX 1969/1970), and yy=99 (2099 vs a 1950–2049 pivot to
    // 1999). Windows Regional Settings default to “interpret as a year
    // between 1930 and 2029”: 00–29 → 2000–2029, 30–99 → 1930–1999. Year 30
    // is that pivot. Mapping it to 1930 would fingerprint a current
    // statement row onto 1930. GTBank four-digit years must not pick up the
    // 2000 offset.
    expect(parseBankDate('15-JAN-30', ['dd-mmm-yy'])).toBe('2030-01-15');
    expect(parseBankDate('15-Jan-1930', ['dd-mmm-yyyy'])).toBe('1930-01-15');
    expect(parseBankDate('15/01/30 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2030-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-30,15-JAN-30,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2030-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1930,REF1,15-Jan-1930,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1930-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/30 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2030-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

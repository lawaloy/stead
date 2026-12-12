import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 36', () => {
  it('maps yy=36 to 2036 instead of 1936, while a four-digit 1936 stays 1936', () => {
    // Distinct from yy=38 (2038 vs the Unix 32-bit time_t 1938–2037
    // window's first 19xx year) and from yy=37 (2037, that window's last
    // 20xx year). NTP's 32-bit seconds-since-1900 era 0 overflows
    // 2036-02-07. A 1936–2035 window (100 years ending the year before
    // that overflow) maps 00–35 → 2000–2035 and 36–99 → 1936–1999. Year
    // 36 is the first year that window sends into 19xx. Year 38 still
    // lands in 1938 there (already locked as Unix Y2038), and year 37
    // still lands in 1937. Access/Kuda 15-JAN-36 would fingerprint a
    // current statement row onto 1936. Distinct from yy=30 (Windows
    // 1930–2029) and yy=41 (Java TwoDigitYearMax=2040). GTBank four-digit
    // years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-36', ['dd-mmm-yy'])).toBe('2036-01-15');
    expect(parseBankDate('15-Jan-1936', ['dd-mmm-yyyy'])).toBe('1936-01-15');
    expect(parseBankDate('15/01/36 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2036-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-36,15-JAN-36,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2036-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1936,REF1,15-Jan-1936,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1936-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/36 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2036-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

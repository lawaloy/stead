import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 37', () => {
  it('maps yy=37 to 2037 instead of 1937, while a four-digit 1937 stays 1937', () => {
    // Distinct from yy=38 (2038 vs the 1938–2037 Y2038 window's first
    // 19xx year) and from yy=39 (2039 vs IBM COBOL /
    // TwoDigitYearMax=2039 last 20xx). 32-bit time_t overflows
    // 2038-01-19. A 1938–2037 window (100 years ending at that overflow)
    // maps 00–37 → 2000–2037 and 38–99 → 1938–1999. Year 37 is the last
    // 20xx year of that window. Year 38 still lands in 1938 there
    // (already locked). An off-by-one `yy >= 37` (instead of `>= 38`)
    // would send 37 into 1937 and fingerprint a current statement row
    // onto 1937. Distinct from yy=30 (Windows 1930–2029 first 19xx) and
    // yy=29 (Windows last 20xx). GTBank four-digit years must not pick
    // up the 2000 offset.
    expect(parseBankDate('15-JAN-37', ['dd-mmm-yy'])).toBe('2037-01-15');
    expect(parseBankDate('15-Jan-1937', ['dd-mmm-yyyy'])).toBe('1937-01-15');
    expect(parseBankDate('15/01/37 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2037-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-37,15-JAN-37,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2037-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1937,REF1,15-Jan-1937,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1937-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/37 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2037-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

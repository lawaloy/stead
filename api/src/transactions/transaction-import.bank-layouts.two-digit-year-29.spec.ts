import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 29', () => {
  it('maps yy=29 to 2029 instead of 1929, while a four-digit 1929 stays 1929', () => {
    // Distinct from yy=30 (2030 vs the Windows 1930–2029 window's first
    // 19xx year) and from yy=19 (2019 vs a 1920–2019 COBOL/Java window's
    // last 20xx year). Windows Regional Settings default to “interpret as
    // a year between 1930 and 2029”: 00–29 → 2000–2029, 30–99 → 1930–1999.
    // Year 29 is the last 20xx year of that window. A 30-only exception
    // (30→2030) that still adds 1900 for 00–29 would fingerprint a current
    // statement row onto 1929. Distinct from yy=49 (Excel 00–49 last 20xx)
    // and yy=00 (Excel 1900/leap). GTBank four-digit years must not pick
    // up the 2000 offset.
    expect(parseBankDate('15-JAN-29', ['dd-mmm-yy'])).toBe('2029-01-15');
    expect(parseBankDate('15-Jan-1929', ['dd-mmm-yyyy'])).toBe('1929-01-15');
    expect(parseBankDate('15/01/29 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2029-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-29,15-JAN-29,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2029-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1929,REF1,15-Jan-1929,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1929-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/29 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2029-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 38', () => {
  it('maps yy=38 to 2038 instead of 1938, while a four-digit 1938 stays 1938', () => {
    // Distinct from yy=30 (2030 vs the Windows 1930–2029 window's first
    // 19xx year) and from yy=68 (2068 vs POSIX 1969–2068 last 20xx year).
    // 32-bit time_t overflows 2038-01-19. A 1938–2037 window (100 years
    // ending at that overflow) maps 00–37 → 2000–2037 and 38–99 →
    // 1938–1999. Year 38 is the first year that window sends into 19xx.
    // Year 30 still lands in 2030 there, and year 68 still lands in 1968
    // (already locked). A 38-only exception that still adds 1900 for
    // 00–37 would fingerprint a current statement row onto 1938. Distinct
    // from yy=70 (Unix epoch) and yy=00 (Excel 1900/leap). GTBank
    // four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-38', ['dd-mmm-yy'])).toBe('2038-01-15');
    expect(parseBankDate('15-Jan-1938', ['dd-mmm-yyyy'])).toBe('1938-01-15');
    expect(parseBankDate('15/01/38 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2038-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-38,15-JAN-38,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2038-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1938,REF1,15-Jan-1938,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1938-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/38 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2038-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

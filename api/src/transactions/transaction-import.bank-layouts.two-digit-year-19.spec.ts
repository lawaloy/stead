import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 19', () => {
  it('maps yy=19 to 2019 instead of 1919, while a four-digit 1919 stays 1919', () => {
    // Distinct from yy=20 (2020 vs a 1920–2019 COBOL/Java window's 1900s
    // side) and from yy=01 (2001 vs a 00-only 1900 special-case onto 1901).
    // IBM COBOL, older Java, and a 1920–2019 century window send 00–19 into
    // 2000–2019 and 20–99 into 1920–1999. Year 19 is the last 20xx year of
    // that window. A 20-only exception (20→2020) that still adds 1900 for
    // 00–19 would fingerprint a current statement row onto 1919. Distinct
    // from yy=00 (Excel 1900/leap) and yy=99 (2099 vs a 1950–2049 pivot to
    // 1999). GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-19', ['dd-mmm-yy'])).toBe('2019-01-15');
    expect(parseBankDate('15-Jan-1919', ['dd-mmm-yyyy'])).toBe('1919-01-15');
    expect(parseBankDate('15/01/19 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2019-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-19,15-JAN-19,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2019-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1919,REF1,15-Jan-1919,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1919-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/19 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2019-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

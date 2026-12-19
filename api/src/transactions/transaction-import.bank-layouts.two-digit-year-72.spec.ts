import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 72', () => {
  it('maps yy=72 to 2072 instead of 1972, while a four-digit 1972 stays 1972', () => {
    // Distinct from yy=71 (2071 vs COBOL SET CENTURY TO 1971 / IBM LE
    // 1971–2070 first 19xx year) and from yy=73 (2073 vs the 1973–2072
    // window's first 19xx year). COBOL SET CENTURY TO 1972 and IBM
    // Language Environment 1972–2071 windows map 00–71 → 2000–2071 and
    // 72–99 → 1972–1999. Year 71 still lands in 2071 there, so it cannot
    // lock the 1972 pivot. Year 72 is the first year that window sends
    // into 19xx. Access/Kuda 15-JAN-72 would fingerprint a current
    // statement row onto 1972. GTBank four-digit years must not pick up
    // the 2000 offset.
    expect(parseBankDate('15-JAN-72', ['dd-mmm-yy'])).toBe('2072-01-15');
    expect(parseBankDate('15-Jan-1972', ['dd-mmm-yyyy'])).toBe('1972-01-15');
    expect(parseBankDate('15/01/72 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2072-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-72,15-JAN-72,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2072-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1972,REF1,15-Jan-1972,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1972-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/72 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2072-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

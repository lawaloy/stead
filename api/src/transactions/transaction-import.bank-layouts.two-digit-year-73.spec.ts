import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 73', () => {
  it('maps yy=73 to 2073 instead of 1973, while a four-digit 1973 stays 1973', () => {
    // Distinct from yy=71 (2071 vs COBOL SET CENTURY TO 1971 / IBM LE
    // 1971–2070 first 19xx year) and from yy=75 (2075 vs the 1975–2074
    // window's first 19xx year). COBOL SET CENTURY TO 1973 and IBM
    // Language Environment 1973–2072 windows map 00–72 → 2000–2072 and
    // 73–99 → 1973–1999. Year 71 still lands in 2071 there, so it cannot
    // lock the 1973 pivot. Year 73 is the first year that window sends
    // into 19xx. Access/Kuda 15-JAN-73 would fingerprint a current
    // statement row onto 1973. GTBank four-digit years must not pick up
    // the 2000 offset.
    expect(parseBankDate('15-JAN-73', ['dd-mmm-yy'])).toBe('2073-01-15');
    expect(parseBankDate('15-Jan-1973', ['dd-mmm-yyyy'])).toBe('1973-01-15');
    expect(parseBankDate('15/01/73 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2073-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-73,15-JAN-73,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2073-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1973,REF1,15-Jan-1973,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1973-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/73 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2073-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 74', () => {
  it('maps yy=74 to 2074 instead of 1974, while a four-digit 1974 stays 1974', () => {
    // Distinct from yy=73 (2073 vs COBOL SET CENTURY TO 1973 / IBM LE
    // 1973–2072 first 19xx year) and from yy=75 (2075 vs the 1975–2074
    // window's first 19xx year). COBOL SET CENTURY TO 1974 and IBM
    // Language Environment 1974–2073 windows map 00–73 → 2000–2073 and
    // 74–99 → 1974–1999. Year 73 still lands in 2073 there, so it cannot
    // lock the 1974 pivot. Year 74 is the first year that window sends
    // into 19xx. Access/Kuda 15-JAN-74 would fingerprint a current
    // statement row onto 1974. GTBank four-digit years must not pick up
    // the 2000 offset.
    expect(parseBankDate('15-JAN-74', ['dd-mmm-yy'])).toBe('2074-01-15');
    expect(parseBankDate('15-Jan-1974', ['dd-mmm-yyyy'])).toBe('1974-01-15');
    expect(parseBankDate('15/01/74 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2074-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-74,15-JAN-74,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2074-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1974,REF1,15-Jan-1974,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1974-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/74 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2074-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

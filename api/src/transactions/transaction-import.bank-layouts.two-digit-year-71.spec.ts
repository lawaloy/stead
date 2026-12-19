import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 71', () => {
  it('maps yy=71 to 2071 instead of 1971, while a four-digit 1971 stays 1971', () => {
    // Distinct from yy=70 (2070 vs POSIX / Unix-epoch 1970) and yy=75
    // (2075 vs COBOL SET CENTURY TO 1975 / IBM LE 1975–2074 first 19xx
    // year). COBOL SET CENTURY TO 1971 and IBM Language Environment
    // 1971–2070 windows map 00–70 → 2000–2070 and 71–99 → 1971–1999.
    // Year 70 still lands in 2070 there, so it cannot lock the 1971
    // pivot. Year 71 is the first year that window sends into 19xx.
    // Access/Kuda 15-JAN-71 would fingerprint a current statement row
    // onto 1971. GTBank four-digit years must not pick up the 2000
    // offset.
    expect(parseBankDate('15-JAN-71', ['dd-mmm-yy'])).toBe('2071-01-15');
    expect(parseBankDate('15-Jan-1971', ['dd-mmm-yyyy'])).toBe('1971-01-15');
    expect(parseBankDate('15/01/71 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2071-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-71,15-JAN-71,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2071-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1971,REF1,15-Jan-1971,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1971-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/71 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2071-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

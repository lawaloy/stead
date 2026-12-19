import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 76', () => {
  it('maps yy=76 to 2076 instead of 1976, while a four-digit 1976 stays 1976', () => {
    // Distinct from yy=75 (2075 vs COBOL SET CENTURY TO 1975 / IBM LE
    // 1975–2074 first 19xx year), from yy=77 (2077 vs the 1977–2076
    // window's first 19xx year), and from yy=79 (2079 vs Windows/COM
    // Calendar.TwoDigitYearMax=2079 last 20xx year). COBOL SET CENTURY
    // TO 1976 and IBM Language Environment 1976–2075 windows map 00–75
    // → 2000–2075 and 76–99 → 1976–1999. Year 75 still lands in 2075
    // there, so it cannot lock the 1976 pivot. Year 76 is the first
    // year that window sends into 19xx. Access/Kuda 15-JAN-76 would
    // fingerprint a current statement row onto 1976. GTBank four-digit
    // years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-76', ['dd-mmm-yy'])).toBe('2076-01-15');
    expect(parseBankDate('15-Jan-1976', ['dd-mmm-yyyy'])).toBe('1976-01-15');
    expect(parseBankDate('15/01/76 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2076-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-76,15-JAN-76,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2076-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1976,REF1,15-Jan-1976,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1976-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/76 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2076-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

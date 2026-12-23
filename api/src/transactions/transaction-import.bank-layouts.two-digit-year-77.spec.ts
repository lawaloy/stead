import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 77', () => {
  it('maps yy=77 to 2077 instead of 1977, while a four-digit 1977 stays 1977', () => {
    // Distinct from yy=73 (2073 vs COBOL SET CENTURY TO 1973 / IBM LE
    // 1973–2072 first 19xx year), from yy=75 (2075 vs the 1975–2074
    // window's first 19xx year), and from yy=79 (2079 vs Windows/COM
    // Calendar.TwoDigitYearMax=2079 last 20xx year). COBOL SET CENTURY
    // TO 1977 and IBM Language Environment 1977–2076 windows map 00–76
    // → 2000–2076 and 77–99 → 1977–1999. Year 75 still lands in 2075
    // there, so it cannot lock the 1977 pivot. Year 77 is the first
    // year that window sends into 19xx. Access/Kuda 15-JAN-77 would
    // fingerprint a current statement row onto 1977. GTBank four-digit
    // years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-77', ['dd-mmm-yy'])).toBe('2077-01-15');
    expect(parseBankDate('15-Jan-1977', ['dd-mmm-yyyy'])).toBe('1977-01-15');
    expect(parseBankDate('15/01/77 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2077-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-77,15-JAN-77,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2077-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1977,REF1,15-Jan-1977,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1977-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/77 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2077-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

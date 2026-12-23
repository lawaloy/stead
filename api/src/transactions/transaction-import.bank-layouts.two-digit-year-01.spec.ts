import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 01', () => {
  it('maps yy=01 to 2001 instead of 1901, while a four-digit 1901 stays 1901', () => {
    // Distinct from yy=00 (2000 vs Excel 1900; 2000 is a leap year and 1900
    // is not) and from yy=20 (2020 vs a 1920–2019 COBOL/Java window). Year
    // 01 is the first two-digit year that is a common year in both 1901 and
    // 2001. A parser that special-cases only 00→2000 because of the leap
    // lock, then adds 1900, would fingerprint a current statement row onto
    // 1901. Distinct from yy=99 (2099 vs a 1950–2049 pivot to 1999). GTBank
    // four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-01', ['dd-mmm-yy'])).toBe('2001-01-15');
    expect(parseBankDate('15-Jan-1901', ['dd-mmm-yyyy'])).toBe('1901-01-15');
    expect(parseBankDate('15/01/01 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2001-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-01,15-JAN-01,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2001-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1901,REF1,15-Jan-1901,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1901-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/01 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2001-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

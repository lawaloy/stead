import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 00', () => {
  it('maps yy=00 to 2000 instead of 1900, while a four-digit 1900 stays 1900', () => {
    // Distinct from yy=70 (2070 vs POSIX 1970) and yy=99 (2099 vs a
    // 1950–2049 pivot to 1999). Excel, COBOL, and “00 means 1900” parsers
    // would fingerprint a current statement row onto 1900. Access 29-FEB-00
    // only locks leap-day validity: a 1900 pivot rejects 29 Feb (1900 is not
    // a leap year) instead of booking 15 January onto the wrong century.
    // GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-00', ['dd-mmm-yy'])).toBe('2000-01-15');
    expect(parseBankDate('15-Jan-1900', ['dd-mmm-yyyy'])).toBe('1900-01-15');
    expect(parseBankDate('15/01/00 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2000-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-00,15-JAN-00,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2000-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1900,REF1,15-Jan-1900,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1900-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/00 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2000-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

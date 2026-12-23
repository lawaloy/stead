import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 70', () => {
  it('maps yy=70 to 2070 instead of 1970, while a four-digit 1970 stays 1970', () => {
    // Distinct from yy=99 (2099 vs a 1950–2049 pivot to 1999). POSIX, Python,
    // Java, and glibc strptime %y send 70–99 into 1970–1999. Access and Kuda
    // only print yy; that 69/70 cutoff would fingerprint a current statement
    // row onto the Unix epoch year. GTBank four-digit years must not pick up
    // the 2000 offset.
    expect(parseBankDate('15-JAN-70', ['dd-mmm-yy'])).toBe('2070-01-15');
    expect(parseBankDate('15-Jan-1970', ['dd-mmm-yyyy'])).toBe('1970-01-15');
    expect(parseBankDate('15/01/70 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2070-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-70,15-JAN-70,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2070-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1970,REF1,15-Jan-1970,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1970-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/70 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2070-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

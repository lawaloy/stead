import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 50', () => {
  it('maps yy=50 to 2050 instead of 1950, while a four-digit 1950 stays 1950', () => {
    // Distinct from yy=49 (2049, the last year of the Windows/Excel 00–49
    // window) and yy=99 (2099 vs a 1950–2049 pivot to 1999). Windows/Excel
    // send 50–99 into 1950–1999. Year 50 is that pivot: mapping it to 1950
    // would fingerprint a current statement row onto 1950. GTBank four-digit
    // years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-50', ['dd-mmm-yy'])).toBe('2050-01-15');
    expect(parseBankDate('15-Jan-1950', ['dd-mmm-yyyy'])).toBe('1950-01-15');
    expect(parseBankDate('15/01/50 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2050-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-50,15-JAN-50,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2050-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1950,REF1,15-Jan-1950,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1950-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/50 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2050-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

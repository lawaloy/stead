import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 99', () => {
  it('maps yy=99 to 2099 instead of 1999, while a four-digit 1999 stays 1999', () => {
    // Distinct from 29-FEB-00 / 29-FEB-24 (those two-digit years are 2000 and
    // 2024, both leap). Access and Kuda only print yy; adding 1900, or a
    // 1950–2049 pivot that sends 50–99 into 1950–1999, would fingerprint a
    // current statement row onto 1999. GTBank four-digit years must not pick
    // up that 2000 offset.
    expect(parseBankDate('15-JAN-99', ['dd-mmm-yy'])).toBe('2099-01-15');
    expect(parseBankDate('15-Jan-1999', ['dd-mmm-yyyy'])).toBe('1999-01-15');
    expect(parseBankDate('15/01/99 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2099-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-99,15-JAN-99,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2099-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1999,REF1,15-Jan-1999,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1999-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/99 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2099-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

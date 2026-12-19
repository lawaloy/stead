import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 82', () => {
  it('maps yy=82 to 2082 instead of 1982, while a four-digit 1982 stays 1982', () => {
    // Distinct from yy=81 (2081 vs Windows/COM Calendar.TwoDigitYearMax=2080
    // first 19xx year) and from yy=80 (2080 vs TwoDigitYearMax=2079 first
    // 19xx year). Windows/COM Calendar.TwoDigitYearMax=2081 maps 00–81 →
    // 2000–2081 and 82–99 → 1982–1999. Year 81 still lands in 2081 there,
    // so it cannot lock the 1982 pivot. Year 82 is the first year that
    // window sends into 19xx. Access/Kuda 15-JAN-82 would fingerprint a
    // current statement row onto 1982. GTBank four-digit years must not
    // pick up the 2000 offset.
    expect(parseBankDate('15-JAN-82', ['dd-mmm-yy'])).toBe('2082-01-15');
    expect(parseBankDate('15-Jan-1982', ['dd-mmm-yyyy'])).toBe('1982-01-15');
    expect(parseBankDate('15/01/82 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2082-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-82,15-JAN-82,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2082-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1982,REF1,15-Jan-1982,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1982-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/82 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2082-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

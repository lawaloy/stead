import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 54', () => {
  it('maps yy=54 to 2054 instead of 1954, while a four-digit 1954 stays 1954', () => {
    // Distinct from yy=53 (2053 vs Calendar.TwoDigitYearMax=2052 first
    // 19xx year), from yy=52 (2052 vs Calendar.TwoDigitYearMax=2051
    // first 19xx year), and from yy=55 (2055 vs insurance/COBOL
    // 1955–2054 first 19xx year). Windows Calendar.TwoDigitYearMax=2053
    // maps 00–53 → 2000–2053 and 54–99 → 1954–1999. Year 53 still lands
    // in 2053 there, so it cannot lock the 1954 pivot: it only locks
    // TwoDigitYearMax=2052's 53→1953. Year 54 is the first year that
    // window sends into 19xx. Year 54 still lands in 2054 under the
    // 1955–2054 window, so year 55 cannot lock this pivot either.
    // Access/Kuda 15-JAN-54 would fingerprint a current statement row
    // onto 1954. GTBank four-digit years must not pick up the 2000
    // offset.
    expect(parseBankDate('15-JAN-54', ['dd-mmm-yy'])).toBe('2054-01-15');
    expect(parseBankDate('15-Jan-1954', ['dd-mmm-yyyy'])).toBe('1954-01-15');
    expect(parseBankDate('15/01/54 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2054-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-54,15-JAN-54,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2054-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1954,REF1,15-Jan-1954,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1954-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/54 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2054-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

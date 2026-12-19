import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 53', () => {
  it('maps yy=53 to 2053 instead of 1953, while a four-digit 1953 stays 1953', () => {
    // Distinct from yy=52 (2052 vs Calendar.TwoDigitYearMax=2051 first
    // 19xx year) and from yy=51 (2051 vs Calendar.TwoDigitYearMax=2050
    // first 19xx year). Windows Calendar.TwoDigitYearMax=2052 maps
    // 00–52 → 2000–2052 and 53–99 → 1953–1999. Year 52 still lands
    // in 2052 there, so it cannot lock the 1953 pivot: it only locks
    // TwoDigitYearMax=2051's 52→1952. Year 53 is the first year that
    // window sends into 19xx. Access/Kuda 15-JAN-53 would fingerprint a
    // current statement row onto 1953. GTBank four-digit years must not
    // pick up the 2000 offset.
    expect(parseBankDate('15-JAN-53', ['dd-mmm-yy'])).toBe('2053-01-15');
    expect(parseBankDate('15-Jan-1953', ['dd-mmm-yyyy'])).toBe('1953-01-15');
    expect(parseBankDate('15/01/53 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2053-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-53,15-JAN-53,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2053-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1953,REF1,15-Jan-1953,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1953-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/53 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2053-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 52', () => {
  it('maps yy=52 to 2052 instead of 1952, while a four-digit 1952 stays 1952', () => {
    // Distinct from yy=51 (2051 vs Calendar.TwoDigitYearMax=2050 first
    // 19xx year) and from yy=50 (2050 vs the Excel/Windows 1950–2049
    // window's first 19xx year). Windows Calendar.TwoDigitYearMax=2051
    // maps 00–51 → 2000–2051 and 52–99 → 1952–1999. Year 51 still lands
    // in 2051 there, so it cannot lock the 1952 pivot: it only locks
    // TwoDigitYearMax=2050's 51→1951. Year 52 is the first year that
    // window sends into 19xx. Access/Kuda 15-JAN-52 would fingerprint a
    // current statement row onto 1952. GTBank four-digit years must not
    // pick up the 2000 offset.
    expect(parseBankDate('15-JAN-52', ['dd-mmm-yy'])).toBe('2052-01-15');
    expect(parseBankDate('15-Jan-1952', ['dd-mmm-yyyy'])).toBe('1952-01-15');
    expect(parseBankDate('15/01/52 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2052-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-52,15-JAN-52,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2052-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1952,REF1,15-Jan-1952,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1952-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/52 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2052-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 58', () => {
  it('maps yy=58 to 2058 instead of 1958, while a four-digit 1958 stays 1958', () => {
    // Distinct from yy=57 (2057 vs Calendar.TwoDigitYearMax=2056 first
    // 19xx year), from yy=56 (2056 vs Calendar.TwoDigitYearMax=2055
    // first 19xx year), and from yy=60 (2060 vs the COBOL / IBM
    // 1960–2059 first 19xx year). Windows Calendar.TwoDigitYearMax=2057
    // maps 00–57 → 2000–2057 and 58–99 → 1958–1999. Year 57 still lands
    // in 2057 there, so it cannot lock the 1958 pivot: it only locks
    // the 2056 window's 57→1957. Year 58 is the first year that window
    // sends into 19xx. Year 58 still lands in 2058 under the 1960–2059
    // window, so year 60 cannot lock this pivot either. Access/Kuda
    // 15-JAN-58 would fingerprint a current statement row onto 1958.
    // GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-58', ['dd-mmm-yy'])).toBe('2058-01-15');
    expect(parseBankDate('15-Jan-1958', ['dd-mmm-yyyy'])).toBe('1958-01-15');
    expect(parseBankDate('15/01/58 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2058-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-58,15-JAN-58,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2058-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1958,REF1,15-Jan-1958,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1958-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/58 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2058-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

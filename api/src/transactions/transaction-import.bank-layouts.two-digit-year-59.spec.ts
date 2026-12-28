import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 59', () => {
  it('maps yy=59 to 2059 instead of 1959, while a four-digit 1959 stays 1959', () => {
    // Distinct from yy=58 (2058 vs Calendar.TwoDigitYearMax=2057 first
    // 19xx year), from yy=57 (2057 vs Calendar.TwoDigitYearMax=2056
    // first 19xx year), and from yy=60 (2060 vs the COBOL / IBM
    // 1960–2059 first 19xx year). Windows Calendar.TwoDigitYearMax=2058
    // maps 00–58 → 2000–2058 and 59–99 → 1959–1999. Year 58 still lands
    // in 2058 there, so it cannot lock the 1959 pivot: it only locks
    // the 2057 window's 58→1958. Year 59 is the first year that window
    // sends into 19xx. Year 59 still lands in 2059 under the 1960–2059
    // window, so year 60 cannot lock this pivot either. Access/Kuda
    // 15-JAN-59 would fingerprint a current statement row onto 1959.
    // GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-59', ['dd-mmm-yy'])).toBe('2059-01-15');
    expect(parseBankDate('15-Jan-1959', ['dd-mmm-yyyy'])).toBe('1959-01-15');
    expect(parseBankDate('15/01/59 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2059-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-59,15-JAN-59,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2059-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1959,REF1,15-Jan-1959,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1959-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/59 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2059-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

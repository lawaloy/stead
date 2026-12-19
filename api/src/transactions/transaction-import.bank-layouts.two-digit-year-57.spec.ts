import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 57', () => {
  it('maps yy=57 to 2057 instead of 1957, while a four-digit 1957 stays 1957', () => {
    // Distinct from yy=56 (2056 vs Calendar.TwoDigitYearMax=2055 first
    // 19xx year), from yy=55 (2055 vs insurance/COBOL 1955–2054 first
    // 19xx year), and from yy=60 (2060 vs the COBOL / IBM 1960–2059
    // first 19xx year). Windows Calendar.TwoDigitYearMax=2056 maps
    // 00–56 → 2000–2056 and 57–99 → 1957–1999. Year 56 still lands in
    // 2056 there, so it cannot lock the 1957 pivot: it only locks the
    // 2055 window's 56→1956. Year 57 is the first year that window
    // sends into 19xx. Year 57 still lands in 2057 under the 1960–2059
    // window, so year 60 cannot lock this pivot either. Access/Kuda
    // 15-JAN-57 would fingerprint a current statement row onto 1957.
    // GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-57', ['dd-mmm-yy'])).toBe('2057-01-15');
    expect(parseBankDate('15-Jan-1957', ['dd-mmm-yyyy'])).toBe('1957-01-15');
    expect(parseBankDate('15/01/57 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2057-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-57,15-JAN-57,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2057-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1957,REF1,15-Jan-1957,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1957-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/57 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2057-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

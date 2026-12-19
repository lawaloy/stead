import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 56', () => {
  it('maps yy=56 to 2056 instead of 1956, while a four-digit 1956 stays 1956', () => {
    // Distinct from yy=55 (2055 vs insurance/COBOL 1955–2054 first
    // 19xx year), from yy=54 (2054 vs Calendar.TwoDigitYearMax=2053
    // first 19xx year), and from yy=60 (2060 vs the COBOL / IBM
    // 1960–2059 first 19xx year). Windows Calendar.TwoDigitYearMax=2055
    // maps 00–55 → 2000–2055 and 56–99 → 1956–1999. Year 55 still lands
    // in 2055 there, so it cannot lock the 1956 pivot: it only locks
    // the 1955–2054 window's 55→1955. Year 56 is the first year that
    // window sends into 19xx. Year 56 still lands in 2056 under the
    // 1960–2059 window, so year 60 cannot lock this pivot either.
    // Access/Kuda 15-JAN-56 would fingerprint a current statement row
    // onto 1956. GTBank four-digit years must not pick up the 2000
    // offset.
    expect(parseBankDate('15-JAN-56', ['dd-mmm-yy'])).toBe('2056-01-15');
    expect(parseBankDate('15-Jan-1956', ['dd-mmm-yyyy'])).toBe('1956-01-15');
    expect(parseBankDate('15/01/56 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2056-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-56,15-JAN-56,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2056-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1956,REF1,15-Jan-1956,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1956-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/56 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2056-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

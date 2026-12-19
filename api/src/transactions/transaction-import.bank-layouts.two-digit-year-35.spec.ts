import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 35', () => {
  it('maps yy=35 to 2035 instead of 1935, while a four-digit 1935 stays 1935', () => {
    // Distinct from yy=34 (2034 vs Calendar.TwoDigitYearMax=2033 first
    // 19xx year), from yy=33 (2033 vs Calendar.TwoDigitYearMax=2032
    // first 19xx year), and from yy=36 (NTP 1936–2035 first 19xx year).
    // Calendar.TwoDigitYearMax=2034 (four years as the window max) maps
    // 00–34 → 2000–2034 and 35–99 → 1935–1999. Year 34 still lands in
    // 2034 there, so it cannot lock the 1935 pivot. Year 36 still lands
    // in 2036 in this window. Year 35 is the first year that window
    // sends into 19xx. Access/Kuda 15-JAN-35 would fingerprint a
    // current statement row onto 1935. GTBank four-digit years must not
    // pick up the 2000 offset.
    expect(parseBankDate('15-JAN-35', ['dd-mmm-yy'])).toBe('2035-01-15');
    expect(parseBankDate('15-Jan-1935', ['dd-mmm-yyyy'])).toBe('1935-01-15');
    expect(parseBankDate('15/01/35 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2035-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-35,15-JAN-35,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2035-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1935,REF1,15-Jan-1935,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1935-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/35 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2035-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 83', () => {
  it('maps yy=83 to 2083 instead of 1983, while a four-digit 1983 stays 1983', () => {
    // Distinct from yy=82 (2082 vs Windows/COM Calendar.TwoDigitYearMax=2081
    // first 19xx year) and from yy=81 (2081 vs TwoDigitYearMax=2080 first
    // 19xx year). Windows/COM Calendar.TwoDigitYearMax=2082 maps 00–82 →
    // 2000–2082 and 83–99 → 1983–1999. Year 82 still lands in 2082 there,
    // so it cannot lock the 1983 pivot. Year 83 is the first year that
    // window sends into 19xx. Access/Kuda 15-JAN-83 would fingerprint a
    // current statement row onto 1983. GTBank four-digit years must not
    // pick up the 2000 offset.
    expect(parseBankDate('15-JAN-83', ['dd-mmm-yy'])).toBe('2083-01-15');
    expect(parseBankDate('15-Jan-1983', ['dd-mmm-yyyy'])).toBe('1983-01-15');
    expect(parseBankDate('15/01/83 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2083-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-83,15-JAN-83,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2083-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1983,REF1,15-Jan-1983,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1983-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/83 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2083-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

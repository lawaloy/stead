import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 81', () => {
  it('maps yy=81 to 2081 instead of 1981, while a four-digit 1981 stays 1981', () => {
    // Distinct from yy=80 (2080 vs Windows/COM Calendar.TwoDigitYearMax=2079
    // first 19xx year) and from yy=79 (2079 vs that window's last 20xx
    // year). Windows/COM Calendar.TwoDigitYearMax=2080 maps 00–80 →
    // 2000–2080 and 81–99 → 1981–1999. Year 80 still lands in 2080 there,
    // so it cannot lock the 1981 pivot. Year 81 is the first year that
    // window sends into 19xx. Access/Kuda 15-JAN-81 would fingerprint a
    // current statement row onto 1981. GTBank four-digit years must not
    // pick up the 2000 offset.
    expect(parseBankDate('15-JAN-81', ['dd-mmm-yy'])).toBe('2081-01-15');
    expect(parseBankDate('15-Jan-1981', ['dd-mmm-yyyy'])).toBe('1981-01-15');
    expect(parseBankDate('15/01/81 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2081-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-81,15-JAN-81,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2081-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1981,REF1,15-Jan-1981,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1981-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/81 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2081-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

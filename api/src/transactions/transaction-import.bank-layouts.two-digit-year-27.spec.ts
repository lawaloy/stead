import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 27', () => {
  it('maps yy=27 to 2027 instead of 1927, while a four-digit 1927 stays 1927', () => {
    // Distinct from yy=29 (2029 vs the Windows 1930–2029 window's last
    // 20xx year) and from yy=20 (2020 vs a 1920–2019 COBOL/Java window's
    // first 19xx year). Calendar.TwoDigitYearMax=2026 (the current year as
    // the window max) maps 00–26 → 2000–2026 and 27–99 → 1927–1999. Year
    // 26 still lands in 2026 there, so it cannot lock the 1927 pivot.
    // Year 27 is the first year that window sends into 19xx. Access/Kuda
    // 15-JAN-27 would fingerprint a current statement row onto 1927.
    // GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-27', ['dd-mmm-yy'])).toBe('2027-01-15');
    expect(parseBankDate('15-Jan-1927', ['dd-mmm-yyyy'])).toBe('1927-01-15');
    expect(parseBankDate('15/01/27 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2027-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-27,15-JAN-27,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2027-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1927,REF1,15-Jan-1927,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1927-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/27 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2027-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 55', () => {
  it('maps yy=55 to 2055 instead of 1955, while a four-digit 1955 stays 1955', () => {
    // Distinct from yy=50 (2050 vs the Excel 1950–2049 window's first
    // 19xx year), from yy=51 (2051 vs TwoDigitYearMax=2050's first 19xx
    // year), and from yy=60 (2060 vs the COBOL / IBM 1960–2059 window's
    // first 19xx year). Insurance and COBOL 1955–2054 windows
    // (SET CENTURY TO 1955 / a 100-year range whose first year is 1955)
    // map 00–54 → 2000–2054 and 55–99 → 1955–1999. Year 54 still lands
    // in 2054 there, so it cannot lock the 1955 pivot. Year 55 is the
    // first year that window sends into 19xx. Access/Kuda 15-JAN-55
    // would fingerprint a current statement row onto 1955. GTBank
    // four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-55', ['dd-mmm-yy'])).toBe('2055-01-15');
    expect(parseBankDate('15-Jan-1955', ['dd-mmm-yyyy'])).toBe('1955-01-15');
    expect(parseBankDate('15/01/55 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2055-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-55,15-JAN-55,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2055-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1955,REF1,15-Jan-1955,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1955-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/55 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2055-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

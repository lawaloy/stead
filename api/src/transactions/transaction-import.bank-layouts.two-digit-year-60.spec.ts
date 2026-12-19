import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 60', () => {
  it('maps yy=60 to 2060 instead of 1960, while a four-digit 1960 stays 1960', () => {
    // Distinct from yy=50 (2050 vs the Excel/Windows 1950–2049 window's
    // first 19xx year) and from yy=51 (2051 vs TwoDigitYearMax=2050's
    // first 19xx year). COBOL, IBM mainframe, and many insurance
    // century windows use 1960–2059: 00–59 → 2000–2059 and 60–99 →
    // 1960–1999. Year 59 still lands in 2059 there, so it cannot lock
    // the 1960 pivot. Year 60 is the first year that window sends into
    // 19xx. Distinct from yy=68 (POSIX 1969–2068 last 20xx) and yy=69
    // (POSIX first 19xx). Access/Kuda 15-JAN-60 would fingerprint a
    // current statement row onto 1960. GTBank four-digit years must not
    // pick up the 2000 offset.
    expect(parseBankDate('15-JAN-60', ['dd-mmm-yy'])).toBe('2060-01-15');
    expect(parseBankDate('15-Jan-1960', ['dd-mmm-yyyy'])).toBe('1960-01-15');
    expect(parseBankDate('15/01/60 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2060-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-60,15-JAN-60,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2060-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1960,REF1,15-Jan-1960,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1960-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/60 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2060-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

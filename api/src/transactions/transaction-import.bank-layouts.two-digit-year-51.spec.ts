import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 51', () => {
  it('maps yy=51 to 2051 instead of 1951, while a four-digit 1951 stays 1951', () => {
    // Distinct from yy=50 (2050 vs the Excel/Windows 1950–2049 window's
    // first 19xx year) and from yy=68 (2068 vs POSIX 1969–2068 last
    // 20xx). Windows Calendar.TwoDigitYearMax=2050 maps 00–50 →
    // 2000–2050 and 51–99 → 1951–1999 (SAP and some Ruby Date.parse
    // windows use the same 1951–2050 range). Year 50 still lands in
    // 2050 there, so it cannot lock the 1951 pivot: it only locks
    // Excel's 50→1950. Year 51 is the first year that window sends into
    // 19xx. Access/Kuda 15-JAN-51 would fingerprint a current statement
    // row onto 1951. GTBank four-digit years must not pick up the 2000
    // offset.
    expect(parseBankDate('15-JAN-51', ['dd-mmm-yy'])).toBe('2051-01-15');
    expect(parseBankDate('15-Jan-1951', ['dd-mmm-yyyy'])).toBe('1951-01-15');
    expect(parseBankDate('15/01/51 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2051-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-51,15-JAN-51,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2051-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1951,REF1,15-Jan-1951,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1951-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/51 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2051-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

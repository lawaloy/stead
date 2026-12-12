import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 79', () => {
  it('maps yy=79 to 2079 instead of 1979, while a four-digit 1979 stays 1979', () => {
    // Distinct from yy=80 (2080 vs the Windows/COM 1980–2079 window's
    // first 19xx year) and from yy=70 (2070 vs POSIX 1970). Windows/COM
    // Calendar.TwoDigitYearMax=2079 maps 00–79 → 2000–2079 and 80–99 →
    // 1980–1999. Year 79 is the last 20xx year of that window. Year 80
    // still lands in 1980 there (already locked), and year 70 still lands
    // in 2070. An off-by-one `yy >= 79` (instead of `>= 80`) would send 79
    // into 1979 and fingerprint a current statement row onto 1979. Excel
    // 50–99 also maps 79→1979; year 50 only locks the Excel 1950 pivot.
    // GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-79', ['dd-mmm-yy'])).toBe('2079-01-15');
    expect(parseBankDate('15-Jan-1979', ['dd-mmm-yyyy'])).toBe('1979-01-15');
    expect(parseBankDate('15/01/79 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2079-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-79,15-JAN-79,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2079-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1979,REF1,15-Jan-1979,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1979-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/79 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2079-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 68', () => {
  it('maps yy=68 to 2068 instead of 1968, while a four-digit 1968 stays 1968', () => {
    // Distinct from yy=49 (2049, last year of the Windows/Excel 00–49
    // window), yy=50 (2050 vs that window's 1950 pivot), yy=69 (2069 vs
    // POSIX 1969), and yy=70 (2070 vs Unix-epoch 1970). POSIX, Python, and
    // glibc strptime %y send 00–68 into 2000–2068 and 69–99 into 1969–1999.
    // Year 68 is the last year of that 2000s window: an off-by-one
    // `yy >= 68` (instead of `>= 69`) would send 68 into 1968 and
    // fingerprint a current statement row onto 1968. Excel 50–99 → 1950–1999
    // also maps 68→1968; year 50 only locks the Excel pivot, not this last
    // POSIX 2000s year. GTBank four-digit years must not pick up the 2000
    // offset.
    expect(parseBankDate('15-JAN-68', ['dd-mmm-yy'])).toBe('2068-01-15');
    expect(parseBankDate('15-Jan-1968', ['dd-mmm-yyyy'])).toBe('1968-01-15');
    expect(parseBankDate('15/01/68 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2068-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-68,15-JAN-68,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2068-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1968,REF1,15-Jan-1968,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1968-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/68 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2068-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

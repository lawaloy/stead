import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 49', () => {
  it('maps yy=49 to 2049 instead of 1949, while a four-digit 1949 stays 1949', () => {
    // Distinct from yy=00 (2000 vs Excel 1900), yy=69 (2069 vs POSIX 1969),
    // yy=70 (2070 vs Unix-epoch 1970), and yy=99 (2099 vs a 1950–2049 pivot
    // to 1999). Windows/Excel “00–49 → 2000–2049, 50–99 → 1950–1999” agrees
    // on 49→2049. An off-by-one `yy >= 49` (instead of `>= 50`) would send
    // 49 into 1949 and fingerprint a current statement row onto 1949.
    // GTBank four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-49', ['dd-mmm-yy'])).toBe('2049-01-15');
    expect(parseBankDate('15-Jan-1949', ['dd-mmm-yyyy'])).toBe('1949-01-15');
    expect(parseBankDate('15/01/49 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2049-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-49,15-JAN-49,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2049-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1949,REF1,15-Jan-1949,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1949-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/49 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2049-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 69', () => {
  it('maps yy=69 to 2069 instead of 1969, while a four-digit 1969 stays 1969', () => {
    // Distinct from yy=70 (2070 vs POSIX/Unix-epoch 1970), yy=00 (2000 vs
    // Excel 1900), and yy=99 (2099 vs a 1950–2049 pivot to 1999). POSIX,
    // Python, and glibc strptime %y send 69–99 into 1969–1999 (00–68 into
    // 2000–2068). Year 69 is that pivot: mapping it to 1969 would fingerprint
    // a current statement row onto 1969. GTBank four-digit years must not
    // pick up the 2000 offset.
    expect(parseBankDate('15-JAN-69', ['dd-mmm-yy'])).toBe('2069-01-15');
    expect(parseBankDate('15-Jan-1969', ['dd-mmm-yyyy'])).toBe('1969-01-15');
    expect(parseBankDate('15/01/69 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2069-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-69,15-JAN-69,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2069-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1969,REF1,15-Jan-1969,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1969-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/69 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2069-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

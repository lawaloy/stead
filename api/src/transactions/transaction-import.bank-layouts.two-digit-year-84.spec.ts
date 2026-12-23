import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 84', () => {
  it('maps yy=84 to 2084 instead of 1984, while a four-digit 1984 stays 1984', () => {
    // Distinct from yy=83 (2083 vs Windows/COM Calendar.TwoDigitYearMax=2082
    // first 19xx year) and from yy=82 (2082 vs TwoDigitYearMax=2081 first
    // 19xx year). Windows/COM Calendar.TwoDigitYearMax=2083 maps 00–83 →
    // 2000–2083 and 84–99 → 1984–1999. Year 83 still lands in 2083 there,
    // so it cannot lock the 1984 pivot. Year 84 is the first year that
    // window sends into 19xx. Access/Kuda 15-JAN-84 would fingerprint a
    // current statement row onto 1984. GTBank four-digit years must not
    // pick up the 2000 offset.
    expect(parseBankDate('15-JAN-84', ['dd-mmm-yy'])).toBe('2084-01-15');
    expect(parseBankDate('15-Jan-1984', ['dd-mmm-yyyy'])).toBe('1984-01-15');
    expect(parseBankDate('15/01/84 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2084-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-84,15-JAN-84,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2084-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1984,REF1,15-Jan-1984,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1984-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/84 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2084-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

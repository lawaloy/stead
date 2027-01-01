import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 61', () => {
  it('maps yy=61 to 2061 instead of 1961, while a four-digit 1961 stays 1961', () => {
    // Distinct from yy=60 (2060 vs the COBOL / IBM 1960–2059 window's
    // first 19xx year), from yy=59 (2059 vs Calendar.TwoDigitYearMax=2058
    // first 19xx year), and from yy=62 (2062 vs COBOL SET CENTURY TO
    // 1962 / 1962–2061 first 19xx year). Windows
    // Calendar.TwoDigitYearMax=2060 maps 00–60 → 2000–2060 and 61–99 →
    // 1961–1999. Year 60 still lands in 2060 there, so it cannot lock
    // the 1961 pivot: it only locks the 2059 window's 60→1960. Year 61
    // is the first year that window sends into 19xx. Year 61 still
    // lands in 2061 under the 1962–2061 window, so year 62 cannot lock
    // this pivot either. Access/Kuda 15-JAN-61 would fingerprint a
    // current statement row onto 1961. GTBank four-digit years must not
    // pick up the 2000 offset.
    expect(parseBankDate('15-JAN-61', ['dd-mmm-yy'])).toBe('2061-01-15');
    expect(parseBankDate('15-Jan-1961', ['dd-mmm-yyyy'])).toBe('1961-01-15');
    expect(parseBankDate('15/01/61 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2061-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-61,15-JAN-61,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2061-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1961,REF1,15-Jan-1961,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1961-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/61 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2061-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

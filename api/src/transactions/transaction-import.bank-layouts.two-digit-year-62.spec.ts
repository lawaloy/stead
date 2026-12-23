import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 62', () => {
  it('maps yy=62 to 2062 instead of 1962, while a four-digit 1962 stays 1962', () => {
    // Distinct from yy=60 (2060 vs the COBOL / IBM 1960–2059 window's
    // first 19xx year) and from yy=65 (2065 vs the COBOL SET CENTURY TO
    // 1965 / IBM LE 1965–2064 window's first 19xx year). COBOL SET
    // CENTURY TO 1962 and 1962–2061 windows map 00–61 → 2000–2061 and
    // 62–99 → 1962–1999. Year 61 still lands in 2061 there, so it cannot
    // lock the 1962 pivot. Year 62 is the first year that window sends
    // into 19xx. Access/Kuda 15-JAN-62 would fingerprint a current
    // statement row onto 1962. GTBank four-digit years must not pick up
    // the 2000 offset.
    expect(parseBankDate('15-JAN-62', ['dd-mmm-yy'])).toBe('2062-01-15');
    expect(parseBankDate('15-Jan-1962', ['dd-mmm-yyyy'])).toBe('1962-01-15');
    expect(parseBankDate('15/01/62 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2062-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-62,15-JAN-62,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2062-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1962,REF1,15-Jan-1962,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1962-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/62 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2062-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

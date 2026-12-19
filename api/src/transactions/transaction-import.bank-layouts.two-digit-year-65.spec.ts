import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda two-digit year 65', () => {
  it('maps yy=65 to 2065 instead of 1965, while a four-digit 1965 stays 1965', () => {
    // Distinct from yy=60 (2060 vs the COBOL / IBM 1960–2059 window's
    // first 19xx year), from yy=68 (2068 vs the POSIX 1969–2068
    // window's last 20xx year), and from yy=69 (2069 vs POSIX first
    // 19xx). COBOL SET CENTURY TO 1965 and IBM LE 1965–2064 windows
    // map 00–64 → 2000–2064 and 65–99 → 1965–1999. Year 64 still lands
    // in 2064 there, so it cannot lock the 1965 pivot. Year 65 is the
    // first year that window sends into 19xx. Access/Kuda 15-JAN-65
    // would fingerprint a current statement row onto 1965. GTBank
    // four-digit years must not pick up the 2000 offset.
    expect(parseBankDate('15-JAN-65', ['dd-mmm-yy'])).toBe('2065-01-15');
    expect(parseBankDate('15-Jan-1965', ['dd-mmm-yyyy'])).toBe('1965-01-15');
    expect(parseBankDate('15/01/65 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2065-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-65,15-JAN-65,Two-digit year inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2065-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-1965,REF1,15-Jan-1965,,5.00,1.00,Four-digit year inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '1965-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/65 10:15:00,5.00,,Two-digit year inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2065-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

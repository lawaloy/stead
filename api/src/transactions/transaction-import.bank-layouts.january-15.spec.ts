import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 15 January dates', () => {
  it('accepts 15 January instead of fingerprinting it onto February', () => {
    // Distinct from 31-JAN (January's last day), from 15-JAN-99 (two-digit
    // year 99 is 2099), from 15-MAY (Date.UTC(2026, 4, 15) is 15 May, same
    // year), and from 28-FEB (February's last non-leap day). Date.UTC(2026,
    // 1, 15) is 15 February: treating January as month 1 (1-based) or
    // copying a 0-based skip that starts months at 1 fingerprints
    // mid-month Access/GTBank/Kuda inflows onto February while 31-JAN
    // still passes. Date.UTC(2026, 0, 15) is 15 January.
    expect(parseBankDate('15-JAN-26', ['dd-mmm-yy'])).toBe('2026-01-15');
    expect(parseBankDate('15-Jan-2026', ['dd-mmm-yyyy'])).toBe('2026-01-15');
    expect(parseBankDate('15/01/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-01-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JAN-26,15-JAN-26,January inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jan-2026,REF1,15-Jan-2026,,5.00,1.00,January inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/01/26 10:15:00,5.00,,January inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-01-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

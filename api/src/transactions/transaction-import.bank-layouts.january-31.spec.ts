import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 31 January dates', () => {
  it('accepts 31 January instead of treating every day-31 as overflow', () => {
    // Distinct from 32-JAN (Date.UTC overflow to 1 February) and from 31-FEB /
    // 31-NOV / 31-APR (those months never have 31). January has 31 days, so
    // rejecting day >= 31 would drop month-end Access/GTBank/Kuda inflows.
    expect(parseBankDate('31-JAN-26', ['dd-mmm-yy'])).toBe('2026-01-31');
    expect(parseBankDate('31-Jan-2026', ['dd-mmm-yyyy'])).toBe('2026-01-31');
    expect(parseBankDate('31/01/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-01-31',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '31-JAN-26,31-JAN-26,Month-end inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-01-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '31-Jan-2026,REF1,31-Jan-2026,,5.00,1.00,Month-end inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-01-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '31/01/26 10:15:00,5.00,,Month-end inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-01-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

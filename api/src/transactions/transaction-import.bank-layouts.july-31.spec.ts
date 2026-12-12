import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 31 July dates', () => {
  it('accepts 31 July instead of applying June 30-day length to July', () => {
    // Distinct from 31-JAN (already locked as a valid 31-day month) and from
    // 31-JUN (rejected; June never has 31). July has 31 days. Treating every
    // J-month as 30 days, or copying June's length onto July, would drop
    // month-end Access/GTBank/Kuda inflows. Date.UTC(2026, 6, 31) is 31 July.
    expect(parseBankDate('31-JUL-26', ['dd-mmm-yy'])).toBe('2026-07-31');
    expect(parseBankDate('31-Jul-2026', ['dd-mmm-yyyy'])).toBe('2026-07-31');
    expect(parseBankDate('31/07/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-07-31',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '31-JUL-26,31-JUL-26,Month-end inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-07-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '31-Jul-2026,REF1,31-Jul-2026,,5.00,1.00,Month-end inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-07-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '31/07/26 10:15:00,5.00,,Month-end inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-07-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

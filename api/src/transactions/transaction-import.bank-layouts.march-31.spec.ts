import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 31 March dates', () => {
  it('accepts 31 March instead of treating Q1 months as 30-day April', () => {
    // Distinct from 31-JAN (January has 31 days), 31-APR (overflow to 1 May),
    // 31-JUN (overflow to 1 July), 31-JUL (July has 31 days), 31-SEP
    // (overflow to 1 October), and 31-DEC (December has 31 days). March has
    // 31 days. Copying April's 30-day length onto March, or skipping the
    // 0-based Date.UTC month adjustment (Date.UTC(2026, 3, 31) is 1 May),
    // would drop month-end Access/GTBank/Kuda inflows or fingerprint them
    // onto May. Date.UTC(2026, 2, 31) is 31 March.
    expect(parseBankDate('31-MAR-26', ['dd-mmm-yy'])).toBe('2026-03-31');
    expect(parseBankDate('31-Mar-2026', ['dd-mmm-yyyy'])).toBe('2026-03-31');
    expect(parseBankDate('31/03/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-03-31',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '31-MAR-26,31-MAR-26,Month-end inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-03-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '31-Mar-2026,REF1,31-Mar-2026,,5.00,1.00,Month-end inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-03-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '31/03/26 10:15:00,5.00,,Month-end inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-03-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

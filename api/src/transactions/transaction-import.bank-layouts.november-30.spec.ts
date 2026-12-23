import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 30 November dates', () => {
  it('accepts 30 November instead of treating 30-day months as February-length', () => {
    // Distinct from 31-NOV (overflow to 1 December), 31-JAN / 31-MAR /
    // 31-JUL / 31-DEC (those months have 31 days), and 31-APR / 31-JUN /
    // 31-SEP (those 30-day months overflow). November has 30 days. Copying
    // February's 28-day length onto November, or skipping the 0-based
    // Date.UTC month adjustment (Date.UTC(2026, 11, 30) is 30 December),
    // would drop month-end Access/GTBank/Kuda inflows or fingerprint them
    // onto December. Date.UTC(2026, 10, 30) is 30 November.
    expect(parseBankDate('30-NOV-26', ['dd-mmm-yy'])).toBe('2026-11-30');
    expect(parseBankDate('30-Nov-2026', ['dd-mmm-yyyy'])).toBe('2026-11-30');
    expect(parseBankDate('30/11/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-11-30',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '30-NOV-26,30-NOV-26,Month-end inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-11-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '30-Nov-2026,REF1,30-Nov-2026,,5.00,1.00,Month-end inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-11-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '30/11/26 10:15:00,5.00,,Month-end inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-11-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 31 August dates', () => {
  it('accepts 31 August instead of treating August as 30-day June', () => {
    // Distinct from 31-JAN / 31-MAR / 31-MAY / 31-JUL / 31-DEC (those 31-day
    // months are already locked), 31-APR / 31-JUN / 31-SEP (those 30-day
    // months overflow), and 30-NOV (30-day last day). August has 31 days.
    // Copying June or September's 30-day length onto August, or skipping
    // the 0-based Date.UTC month adjustment (Date.UTC(2026, 8, 31) is
    // 1 October), would drop month-end Access/GTBank/Kuda inflows or
    // fingerprint them onto October. Date.UTC(2026, 7, 31) is 31 August.
    expect(parseBankDate('31-AUG-26', ['dd-mmm-yy'])).toBe('2026-08-31');
    expect(parseBankDate('31-Aug-2026', ['dd-mmm-yyyy'])).toBe('2026-08-31');
    expect(parseBankDate('31/08/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-08-31',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '31-AUG-26,31-AUG-26,Month-end inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-08-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '31-Aug-2026,REF1,31-Aug-2026,,5.00,1.00,Month-end inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-08-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '31/08/26 10:15:00,5.00,,Month-end inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-08-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 31 May dates', () => {
  it('accepts 31 May instead of treating May as 30-day April', () => {
    // Distinct from 31-JAN / 31-MAR / 31-JUL / 31-DEC (those 31-day months
    // are already locked), 31-APR / 31-JUN / 31-SEP (those 30-day months
    // overflow), and 30-NOV (30-day last day). May has 31 days. Copying
    // April's 30-day length onto May, or skipping the 0-based Date.UTC month
    // adjustment (Date.UTC(2026, 5, 31) is 1 July), would drop month-end
    // Access/GTBank/Kuda inflows or fingerprint them onto July.
    // Date.UTC(2026, 4, 31) is 31 May.
    expect(parseBankDate('31-MAY-26', ['dd-mmm-yy'])).toBe('2026-05-31');
    expect(parseBankDate('31-May-2026', ['dd-mmm-yyyy'])).toBe('2026-05-31');
    expect(parseBankDate('31/05/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-05-31',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '31-MAY-26,31-MAY-26,Month-end inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-05-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '31-May-2026,REF1,31-May-2026,,5.00,1.00,Month-end inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-05-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '31/05/26 10:15:00,5.00,,Month-end inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-05-31T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

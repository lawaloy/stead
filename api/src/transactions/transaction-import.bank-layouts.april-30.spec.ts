import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 30 April dates', () => {
  it('accepts 30 April instead of treating April as February-length', () => {
    // Distinct from 30-NOV (the other 30-day last day already locked), 31-APR
    // (April overflow to 1 May), 31-JAN / 31-MAR / 31-MAY (those months have
    // 31 days), and 31-JUN / 31-SEP (those 30-day months overflow). April has
    // 30 days. Copying February's 28-day length onto April, or skipping the
    // 0-based Date.UTC month adjustment (Date.UTC(2026, 4, 30) is 30 May),
    // would drop month-end Access/GTBank/Kuda inflows or fingerprint them
    // onto May. Date.UTC(2026, 3, 30) is 30 April.
    expect(parseBankDate('30-APR-26', ['dd-mmm-yy'])).toBe('2026-04-30');
    expect(parseBankDate('30-Apr-2026', ['dd-mmm-yyyy'])).toBe('2026-04-30');
    expect(parseBankDate('30/04/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-04-30',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '30-APR-26,30-APR-26,Month-end inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-04-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '30-Apr-2026,REF1,30-Apr-2026,,5.00,1.00,Month-end inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-04-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '30/04/26 10:15:00,5.00,,Month-end inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-04-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 30 May dates', () => {
  it('accepts 30 May instead of fingerprinting it onto June', () => {
    // Distinct from 15-MAY (mid-month) and 31-MAY (May's last day).
    // Date.UTC(2026, 5, 31) is 1 July, so a last-day lock can still look
    // like a July overflow rather than a 30 May miss. Date.UTC(2026, 5, 30)
    // is 30 June, a valid calendar day: copying a 0-based skip that treats
    // May as month 5 fingerprints 30 May Access/GTBank/Kuda inflows onto
    // June with no overflow. Date.UTC(2026, 4, 30) is 30 May. Distinct from
    // 30-APR / 30-JUN / 30-SEP / 30-NOV (those months' last days).
    expect(parseBankDate('30-MAY-26', ['dd-mmm-yy'])).toBe('2026-05-30');
    expect(parseBankDate('30-May-2026', ['dd-mmm-yyyy'])).toBe('2026-05-30');
    expect(parseBankDate('30/05/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-05-30',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '30-MAY-26,30-MAY-26,May inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-05-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '30-May-2026,REF1,30-May-2026,,5.00,1.00,May inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-05-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '30/05/26 10:15:00,5.00,,May inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-05-30T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

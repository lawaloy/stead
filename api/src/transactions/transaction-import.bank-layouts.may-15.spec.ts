import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 15 May dates', () => {
  it('accepts 15 May instead of fingerprinting it onto June', () => {
    // Distinct from 15-JUN (Date.UTC(2026, 5, 15) is 15 June, same year),
    // from 15-JUL (Date.UTC(2026, 7, 15) is 15 August, same year), from
    // 15-AUG (Date.UTC(2026, 8, 15) is 15 September, same year), and from
    // 31-MAY (May's last day). Date.UTC(2026, 5, 31) is 1 July, so a
    // last-day lock can still look like a July overflow rather than a May
    // mid-month miss. Date.UTC(2026, 5, 15) is 15 June: copying a 0-based
    // skip that treats May as month 5 fingerprints mid-month
    // Access/GTBank/Kuda inflows onto June. Date.UTC(2026, 4, 15) is 15
    // May.
    expect(parseBankDate('15-MAY-26', ['dd-mmm-yy'])).toBe('2026-05-15');
    expect(parseBankDate('15-May-2026', ['dd-mmm-yyyy'])).toBe('2026-05-15');
    expect(parseBankDate('15/05/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-05-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-MAY-26,15-MAY-26,May inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-05-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-May-2026,REF1,15-May-2026,,5.00,1.00,May inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-05-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/05/26 10:15:00,5.00,,May inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-05-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 28 February dates', () => {
  it('accepts 28 February instead of treating non-leap February as 27 days', () => {
    // Distinct from 29-FEB-24 / 29-FEB-00 (Gregorian leap days), 29-FEB-26
    // (common-year overflow to 1 March), 30-FEB / 31-FEB (February never has
    // those days), and 30-NOV (30-day last day). February has 28 days in a
    // common year. Copying a 27-day length onto February, or skipping the
    // 0-based Date.UTC month adjustment (Date.UTC(2026, 2, 28) is 28 March),
    // would drop month-end Access/GTBank/Kuda inflows or fingerprint them
    // onto March. Date.UTC(2026, 1, 28) is 28 February. 28 February remains
    // valid in a leap year; it is not an overflow of day 29.
    expect(parseBankDate('28-FEB-26', ['dd-mmm-yy'])).toBe('2026-02-28');
    expect(parseBankDate('28-FEB-24', ['dd-mmm-yy'])).toBe('2024-02-28');
    expect(parseBankDate('28-Feb-2026', ['dd-mmm-yyyy'])).toBe('2026-02-28');
    expect(parseBankDate('28/02/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-02-28',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '28-FEB-26,28-FEB-26,Month-end inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-02-28T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '28-Feb-2026,REF1,28-Feb-2026,,5.00,1.00,Month-end inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-02-28T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '28/02/26 10:15:00,5.00,,Month-end inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-02-28T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

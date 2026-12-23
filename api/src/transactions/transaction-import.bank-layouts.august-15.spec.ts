import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 15 August dates', () => {
  it('accepts 15 August instead of fingerprinting it onto September', () => {
    // Distinct from 15-JUL (Date.UTC(2026, 7, 15) is 15 August, same year),
    // from 15-JUN (Date.UTC(2026, 6, 15) stays 15 July, same year), from
    // 15-OCT (Date.UTC(2026, 10, 15) stays 15 November, same year), and
    // from 31-AUG (August's last day). Date.UTC(2026, 8, 31) is 31
    // September, which overflows to 1 October, so a last-day lock can
    // still look like an October overflow rather than an August
    // mid-month miss. Date.UTC(2026, 8, 15) is 15 September: copying a
    // 0-based skip that treats August as month 8 fingerprints mid-month
    // Access/GTBank/Kuda inflows onto September. Date.UTC(2026, 7, 15)
    // is 15 August.
    expect(parseBankDate('15-AUG-26', ['dd-mmm-yy'])).toBe('2026-08-15');
    expect(parseBankDate('15-Aug-2026', ['dd-mmm-yyyy'])).toBe('2026-08-15');
    expect(parseBankDate('15/08/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-08-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-AUG-26,15-AUG-26,August inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-08-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Aug-2026,REF1,15-Aug-2026,,5.00,1.00,August inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-08-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/08/26 10:15:00,5.00,,August inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-08-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 15 July dates', () => {
  it('accepts 15 July instead of fingerprinting it onto August', () => {
    // Distinct from 15-JUN (Date.UTC(2026, 6, 15) stays 15 July, same year),
    // from 15-OCT (Date.UTC(2026, 10, 15) stays 15 November, same year),
    // from 15-NOV (Date.UTC(2026, 11, 15) stays 15 December, same year),
    // and from 15-DEC (Date.UTC(2026, 12, 15) is 15 January 2027). 31-JUL
    // already locks July's last day, but Date.UTC(2026, 7, 31) is 31 August,
    // so a 0-based skip can still look like an August last day rather than
    // a July mid-month miss. Date.UTC(2026, 7, 15) is 15 August: copying a
    // 0-based skip that treats July as month 7 fingerprints mid-month
    // Access/GTBank/Kuda inflows onto August. Date.UTC(2026, 6, 15) is
    // 15 July.
    expect(parseBankDate('15-JUL-26', ['dd-mmm-yy'])).toBe('2026-07-15');
    expect(parseBankDate('15-Jul-2026', ['dd-mmm-yyyy'])).toBe('2026-07-15');
    expect(parseBankDate('15/07/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-07-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-JUL-26,15-JUL-26,July inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-07-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Jul-2026,REF1,15-Jul-2026,,5.00,1.00,July inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-07-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/07/26 10:15:00,5.00,,July inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-07-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

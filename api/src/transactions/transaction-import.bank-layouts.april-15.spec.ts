import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 15 April dates', () => {
  it('accepts 15 April instead of fingerprinting it onto May', () => {
    // Distinct from 30-APR (April's last day), from 31-APR (April overflow
    // to 1 May), from 15-MAR (Date.UTC(2026, 2, 15) is 15 March), and from
    // 15-MAY (Date.UTC(2026, 4, 15) is 15 May). Date.UTC(2026, 4, 15) is
    // 15 May: treating April as month 4 (1-based) or copying a 0-based skip
    // that starts months at 1 fingerprints mid-month Access/GTBank/Kuda
    // inflows onto May while 30-APR still passes. Date.UTC(2026, 3, 15) is
    // 15 April.
    expect(parseBankDate('15-APR-26', ['dd-mmm-yy'])).toBe('2026-04-15');
    expect(parseBankDate('15-Apr-2026', ['dd-mmm-yyyy'])).toBe('2026-04-15');
    expect(parseBankDate('15/04/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-04-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-APR-26,15-APR-26,April inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-04-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Apr-2026,REF1,15-Apr-2026,,5.00,1.00,April inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-04-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/04/26 10:15:00,5.00,,April inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-04-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

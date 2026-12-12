import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 15 March dates', () => {
  it('accepts 15 March instead of fingerprinting it onto April', () => {
    // Distinct from 31-MAR (March's last day), from 15-JAN (Date.UTC(2026,
    // 0, 15) is 15 January), from 15-MAY (Date.UTC(2026, 4, 15) is 15 May),
    // and from 15-JUN (Date.UTC(2026, 5, 15) is 15 June). Date.UTC(2026, 3,
    // 15) is 15 April: treating March as month 3 (1-based) or copying a
    // 0-based skip that starts months at 1 fingerprints mid-month
    // Access/GTBank/Kuda inflows onto April while 31-MAR still passes.
    // Date.UTC(2026, 2, 15) is 15 March.
    expect(parseBankDate('15-MAR-26', ['dd-mmm-yy'])).toBe('2026-03-15');
    expect(parseBankDate('15-Mar-2026', ['dd-mmm-yyyy'])).toBe('2026-03-15');
    expect(parseBankDate('15/03/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-03-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-MAR-26,15-MAR-26,March inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-03-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Mar-2026,REF1,15-Mar-2026,,5.00,1.00,March inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-03-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/03/26 10:15:00,5.00,,March inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-03-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

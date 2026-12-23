import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 15 September dates', () => {
  it('accepts 15 September instead of fingerprinting it onto October', () => {
    // Distinct from 30-SEP (September's last day), from 31-SEP (overflow
    // reject), from 15-AUG (Date.UTC(2026, 8, 15) is 15 September), and
    // from 15-OCT (Date.UTC(2026, 10, 15) is 15 November). Date.UTC(2026,
    // 9, 15) is 15 October: treating September as month 9 (1-based) or
    // copying a 0-based skip that starts months at 1 fingerprints
    // mid-month Access/GTBank/Kuda inflows onto October while 30-SEP still
    // passes. Date.UTC(2026, 8, 15) is 15 September.
    expect(parseBankDate('15-SEP-26', ['dd-mmm-yy'])).toBe('2026-09-15');
    expect(parseBankDate('15-Sep-2026', ['dd-mmm-yyyy'])).toBe('2026-09-15');
    expect(parseBankDate('15/09/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-09-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-SEP-26,15-SEP-26,September inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-09-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Sep-2026,REF1,15-Sep-2026,,5.00,1.00,September inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-09-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/09/26 10:15:00,5.00,,September inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-09-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

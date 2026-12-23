import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 15 February dates', () => {
  it('accepts 15 February instead of fingerprinting it onto March', () => {
    // Distinct from 28-FEB (February's last day in a common year), from
    // 29-FEB leap/overflow, from 30-FEB / 31-FEB (February never has those
    // days), and from 15-JAN / 15-MAR. Date.UTC(2026, 2, 15) is 15 March:
    // treating February as month 2 (1-based) or copying a 0-based skip that
    // starts months at 1 fingerprints mid-month Access/GTBank/Kuda inflows
    // onto March while 28-FEB still passes. Date.UTC(2026, 1, 15) is
    // 15 February.
    expect(parseBankDate('15-FEB-26', ['dd-mmm-yy'])).toBe('2026-02-15');
    expect(parseBankDate('15-Feb-2026', ['dd-mmm-yyyy'])).toBe('2026-02-15');
    expect(parseBankDate('15/02/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-02-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-FEB-26,15-FEB-26,February inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-02-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Feb-2026,REF1,15-Feb-2026,,5.00,1.00,February inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-02-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/02/26 10:15:00,5.00,,February inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-02-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

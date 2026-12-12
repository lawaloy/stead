import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 15 November dates', () => {
  it('accepts 15 November instead of fingerprinting it onto December', () => {
    // Distinct from 15-JUN (Date.UTC(2026, 6, 15) stays 15 July, same year),
    // from 15-OCT (Date.UTC(2026, 10, 15) stays 15 November, same year), and
    // from 15-DEC (Date.UTC(2026, 12, 15) is 15 January 2027). 30-NOV already
    // locks November's last day, but Date.UTC(2026, 11, 30) is 30 December,
    // so a 0-based skip can still look like a December last day rather than
    // a November mid-month miss. Date.UTC(2026, 11, 15) is 15 December:
    // copying a 0-based skip that treats November as month 11 fingerprints
    // mid-month Access/GTBank/Kuda inflows onto December. Date.UTC(2026, 10,
    // 15) is 15 November.
    expect(parseBankDate('15-NOV-26', ['dd-mmm-yy'])).toBe('2026-11-15');
    expect(parseBankDate('15-Nov-2026', ['dd-mmm-yyyy'])).toBe('2026-11-15');
    expect(parseBankDate('15/11/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-11-15',
    );

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '15-NOV-26,15-NOV-26,November inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2026-11-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '15-Nov-2026,REF1,15-Nov-2026,,5.00,1.00,November inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2026-11-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/11/26 10:15:00,5.00,,November inflow',
      ].join('\n'),
    );
    expect(kuda).toMatchObject({
      occurredAt: '2026-11-15T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });
});

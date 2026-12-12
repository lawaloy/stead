import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Kuda day-first datetime dates', () => {
  it('treats 05/06/26 as 5 June, not 6 May', () => {
    // Distinct from 15/01/26 (day 15 cannot be a US month) and from the
    // generic adapter's 13/01/2026 (4-digit year, no time). Date.parse and
    // MM/DD locales would book the inflow on 6 May. parseBankDate is day-first.
    expect(parseBankDate('05/06/26 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2026-06-05',
    );

    const [row] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '05/06/26 10:15:00,5.00,,Ambiguous slash date',
      ].join('\n'),
    );
    expect(row).toMatchObject({
      occurredAt: '2026-06-05T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });

  it('rejects 31 April instead of overflowing to 1 May', () => {
    // isoDate rejects calendar-invalid days. new Date(Date.UTC(2026, 3, 31))
    // is 1 May, which would fingerprint the wrong statement row.
    expect(
      parseBankDate('31/04/26 10:15:00', ['dd/mm/yy hh:mm:ss']),
    ).toBeNull();

    const [row] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '31/04/26 10:15:00,5.00,,Impossible day',
      ].join('\n'),
    );
    expect(row.occurredAt).toBeNull();
    expect(row.fingerprint).toBeNull();
    expect(row.error).toContain('Date must use YYYY-MM-DD');
  });
});

import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Kuda leap-day datetime dates', () => {
  it('accepts 29 February on a Gregorian leap year', () => {
    // Distinct from the canonical adapter's 2024-02-29 (ISO, no time) and
    // from 15/01/26 (unambiguous day). Date.UTC(2024, 1, 29) is 29 Feb;
    // a two-digit year of 24 must not be treated as 1924.
    expect(parseBankDate('29/02/24 10:15:00', ['dd/mm/yy hh:mm:ss'])).toBe(
      '2024-02-29',
    );

    const [row] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '29/02/24 10:15:00,5.00,,Leap day inflow',
      ].join('\n'),
    );
    expect(row).toMatchObject({
      occurredAt: '2024-02-29T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });

  it('rejects 29 February in a common year instead of overflowing to 1 March', () => {
    // Distinct from 31/04/26 (April never has 31). 2026 is not a leap year.
    // Date.UTC(2026, 1, 29) is 1 March, which would fingerprint the wrong
    // statement row. isoDate rejects the overflow.
    expect(
      parseBankDate('29/02/26 10:15:00', ['dd/mm/yy hh:mm:ss']),
    ).toBeNull();

    const [row] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '29/02/26 10:15:00,5.00,,Impossible leap day',
      ].join('\n'),
    );
    expect(row.occurredAt).toBeNull();
    expect(row.fingerprint).toBeNull();
    expect(row.error).toContain('Date must use YYYY-MM-DD');
  });
});

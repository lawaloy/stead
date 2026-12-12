import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access and GTBank leap-day month-name dates', () => {
  it('accepts 29 February on a Gregorian leap year in both two-digit and four-digit year formats', () => {
    // Distinct from Kuda 29/02/24 (slash datetime) and from 06-MAR-26 (unambiguous
    // March). Access statements use dd-mmm-yy; older GTBank exports use
    // dd-mmm-yyyy. Date.UTC(2024, 1, 29) is 29 Feb; a two-digit year of 24
    // must not be treated as 1924, and 00 must be 2000 (a leap year), not 1900.
    expect(parseBankDate('29-FEB-24', ['dd-mmm-yy'])).toBe('2024-02-29');
    expect(parseBankDate('29-FEB-00', ['dd-mmm-yy'])).toBe('2000-02-29');
    expect(parseBankDate('29-Feb-2024', ['dd-mmm-yyyy'])).toBe('2024-02-29');

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '29-FEB-24,29-FEB-24,Leap day inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access).toMatchObject({
      occurredAt: '2024-02-29T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '29-Feb-2024,REF1,29-Feb-2024,,5.00,1.00,Leap day inflow',
      ].join('\n'),
    );
    expect(gtbank).toMatchObject({
      occurredAt: '2024-02-29T12:00:00.000Z',
      direction: 'in',
      amountKobo: 500,
      error: null,
    });
  });

  it('rejects 29 February in a common year instead of overflowing to 1 March', () => {
    // Distinct from Access 31-FEB-26 (February never has 31) and from Kuda
    // 29/02/26. Date.UTC(2026, 1, 29) is 1 March, which would fingerprint the
    // wrong statement row. isoDate rejects the overflow for both year widths.
    expect(parseBankDate('29-FEB-26', ['dd-mmm-yy'])).toBeNull();
    expect(parseBankDate('29-Feb-2026', ['dd-mmm-yyyy'])).toBeNull();
    expect(parseBankDate('29-Feb-1900', ['dd-mmm-yyyy'])).toBeNull();

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '29-FEB-26,29-FEB-26,Impossible leap day,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access.occurredAt).toBeNull();
    expect(access.fingerprint).toBeNull();
    expect(access.error).toContain('Date must use YYYY-MM-DD');

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '29-Feb-2026,REF1,29-Feb-2026,,5.00,1.00,Impossible leap day',
      ].join('\n'),
    );
    expect(gtbank.occurredAt).toBeNull();
    expect(gtbank.fingerprint).toBeNull();
    expect(gtbank.error).toContain('Date must use YYYY-MM-DD');
  });
});

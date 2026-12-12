import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda overflowing day-of-month dates', () => {
  it('rejects day 00 instead of rolling into the previous month or year', () => {
    // Distinct from 29-FEB leap overflow and from 31-FEB / 31-APR (those
    // months never have 31). Date.UTC(2026, 0, 0) is 31 December 2025, which
    // would fingerprint a January statement row onto the previous year.
    expect(parseBankDate('00-JAN-26', ['dd-mmm-yy'])).toBeNull();
    expect(parseBankDate('00-Jan-2026', ['dd-mmm-yyyy'])).toBeNull();
    expect(
      parseBankDate('00/01/26 10:15:00', ['dd/mm/yy hh:mm:ss']),
    ).toBeNull();

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '00-JAN-26,00-JAN-26,Day zero inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access.occurredAt).toBeNull();
    expect(access.fingerprint).toBeNull();
    expect(access.error).toContain('Date must use YYYY-MM-DD');

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '00-Jan-2026,REF1,00-Jan-2026,,5.00,1.00,Day zero inflow',
      ].join('\n'),
    );
    expect(gtbank.occurredAt).toBeNull();
    expect(gtbank.fingerprint).toBeNull();
    expect(gtbank.error).toContain('Date must use YYYY-MM-DD');

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '00/01/26 10:15:00,5.00,,Day zero inflow',
      ].join('\n'),
    );
    expect(kuda.occurredAt).toBeNull();
    expect(kuda.fingerprint).toBeNull();
    expect(kuda.error).toContain('Date must use YYYY-MM-DD');
  });

  it('rejects day 32 instead of overflowing into the next month', () => {
    // Date.UTC(2026, 0, 32) is 1 February. A January 32 row would otherwise
    // book and fingerprint as 1 Feb, colliding with a real next-month debit.
    expect(parseBankDate('32-JAN-26', ['dd-mmm-yy'])).toBeNull();
    expect(parseBankDate('32-Jan-2026', ['dd-mmm-yyyy'])).toBeNull();
    expect(
      parseBankDate('32/01/26 10:15:00', ['dd/mm/yy hh:mm:ss']),
    ).toBeNull();

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '32-JAN-26,32-JAN-26,Overflowing day inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access.occurredAt).toBeNull();
    expect(access.fingerprint).toBeNull();
    expect(access.error).toContain('Date must use YYYY-MM-DD');

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '32-Jan-2026,REF1,32-Jan-2026,,5.00,1.00,Overflowing day inflow',
      ].join('\n'),
    );
    expect(gtbank.occurredAt).toBeNull();
    expect(gtbank.fingerprint).toBeNull();
    expect(gtbank.error).toContain('Date must use YYYY-MM-DD');

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '32/01/26 10:15:00,5.00,,Overflowing day inflow',
      ].join('\n'),
    );
    expect(kuda.occurredAt).toBeNull();
    expect(kuda.fingerprint).toBeNull();
    expect(kuda.error).toContain('Date must use YYYY-MM-DD');
  });
});

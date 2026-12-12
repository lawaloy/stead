import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('GTBank Gregorian century non-leap February 29 dates', () => {
  it('rejects 29 February 2100 instead of overflowing to 1 March', () => {
    // Distinct from 29-FEB-00 / 29-FEB-24 (2000 and 2024 are Gregorian leap
    // years; 2000 is a century divisible by 400) and from 29-Feb-1900 (a
    // past century that is not a leap year). 2100 is divisible by 4 but not
    // by 400, so it is not a leap year. Date.UTC(2100, 1, 29) is 1 March
    // 2100, which would fingerprint a February statement row onto a later
    // debit. A year%4===0 leap check would accept 2100 after locking 1900.
    // Access and Kuda layouts only have two-digit years and cannot
    // represent 2100; the shared four-digit parser and GTBank exports can.
    expect(parseBankDate('29-Feb-2100', ['dd-mmm-yyyy'])).toBeNull();

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '29-Feb-2100,REF1,29-Feb-2100,,5.00,1.00,Century non-leap day',
      ].join('\n'),
    );
    expect(gtbank.occurredAt).toBeNull();
    expect(gtbank.fingerprint).toBeNull();
    expect(gtbank.error).toContain('Date must use YYYY-MM-DD');
  });
});

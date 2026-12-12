import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 31 February dates', () => {
  it('rejects 31 February instead of overflowing into March', () => {
    // Distinct from 29-FEB leap overflow (February can have 29) and from
    // 32-JAN / 31-NOV / 31-APR. Date.UTC(2026, 1, 31) is 3 March because
    // 2026 is a common year, which would fingerprint a February statement
    // row onto a later debit.
    expect(parseBankDate('31-FEB-26', ['dd-mmm-yy'])).toBeNull();
    expect(parseBankDate('31-Feb-2026', ['dd-mmm-yyyy'])).toBeNull();
    expect(
      parseBankDate('31/02/26 10:15:00', ['dd/mm/yy hh:mm:ss']),
    ).toBeNull();

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '31-FEB-26,31-FEB-26,February 31 inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access.occurredAt).toBeNull();
    expect(access.fingerprint).toBeNull();
    expect(access.error).toContain('Date must use YYYY-MM-DD');

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '31-Feb-2026,REF1,31-Feb-2026,,5.00,1.00,February 31 inflow',
      ].join('\n'),
    );
    expect(gtbank.occurredAt).toBeNull();
    expect(gtbank.fingerprint).toBeNull();
    expect(gtbank.error).toContain('Date must use YYYY-MM-DD');

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '31/02/26 10:15:00,5.00,,February 31 inflow',
      ].join('\n'),
    );
    expect(kuda.occurredAt).toBeNull();
    expect(kuda.fingerprint).toBeNull();
    expect(kuda.error).toContain('Date must use YYYY-MM-DD');
  });
});

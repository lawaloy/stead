import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 31 April dates', () => {
  it('rejects 31 April instead of overflowing into May', () => {
    // Distinct from 31-JAN (January has 31 days), 31-JUN (overflow to 1 July),
    // 31-NOV (overflow to 1 December), and 31-FEB (overflow to 3 March).
    // April never has 31 days. Date.UTC(2026, 3, 31) is 1 May, which would
    // fingerprint an April statement row onto a later debit.
    expect(parseBankDate('31-APR-26', ['dd-mmm-yy'])).toBeNull();
    expect(parseBankDate('31-Apr-2026', ['dd-mmm-yyyy'])).toBeNull();
    expect(
      parseBankDate('31/04/26 10:15:00', ['dd/mm/yy hh:mm:ss']),
    ).toBeNull();

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '31-APR-26,31-APR-26,April 31 inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access.occurredAt).toBeNull();
    expect(access.fingerprint).toBeNull();
    expect(access.error).toContain('Date must use YYYY-MM-DD');

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '31-Apr-2026,REF1,31-Apr-2026,,5.00,1.00,April 31 inflow',
      ].join('\n'),
    );
    expect(gtbank.occurredAt).toBeNull();
    expect(gtbank.fingerprint).toBeNull();
    expect(gtbank.error).toContain('Date must use YYYY-MM-DD');

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '31/04/26 10:15:00,5.00,,April 31 inflow',
      ].join('\n'),
    );
    expect(kuda.occurredAt).toBeNull();
    expect(kuda.fingerprint).toBeNull();
    expect(kuda.error).toContain('Date must use YYYY-MM-DD');
  });
});

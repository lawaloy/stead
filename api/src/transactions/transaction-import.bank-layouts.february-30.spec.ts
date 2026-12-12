import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 30 February dates', () => {
  it('rejects 30 February instead of overflowing into March', () => {
    // Distinct from 29-FEB-26 (Date.UTC overflow to 1 March in a common year)
    // and from 31-FEB-26 (overflow to 3 March). February never has 30 days,
    // even in a leap year. Date.UTC(2026, 1, 30) is 2 March, which would
    // fingerprint a February statement row onto a later debit.
    expect(parseBankDate('30-FEB-26', ['dd-mmm-yy'])).toBeNull();
    expect(parseBankDate('30-Feb-2026', ['dd-mmm-yyyy'])).toBeNull();
    expect(
      parseBankDate('30/02/26 10:15:00', ['dd/mm/yy hh:mm:ss']),
    ).toBeNull();

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '30-FEB-26,30-FEB-26,February 30 inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access.occurredAt).toBeNull();
    expect(access.fingerprint).toBeNull();
    expect(access.error).toContain('Date must use YYYY-MM-DD');

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '30-Feb-2026,REF1,30-Feb-2026,,5.00,1.00,February 30 inflow',
      ].join('\n'),
    );
    expect(gtbank.occurredAt).toBeNull();
    expect(gtbank.fingerprint).toBeNull();
    expect(gtbank.error).toContain('Date must use YYYY-MM-DD');

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '30/02/26 10:15:00,5.00,,February 30 inflow',
      ].join('\n'),
    );
    expect(kuda.occurredAt).toBeNull();
    expect(kuda.fingerprint).toBeNull();
    expect(kuda.error).toContain('Date must use YYYY-MM-DD');
  });
});

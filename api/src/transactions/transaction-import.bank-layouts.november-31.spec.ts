import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 31 November dates', () => {
  it('rejects 31 November instead of overflowing into December', () => {
    // Distinct from overflowing-month's Access/GTBank 31-NOV (no Kuda
    // 31/11 lock), from 31-APR (overflow to 1 May), 31-JUN (overflow to 1
    // July), 31-SEP (overflow to 1 October), and 30-NOV (November's last
    // day). November never has 31 days. Date.UTC(2026, 10, 31) is 1
    // December, which would fingerprint a November statement row onto a
    // later debit while 30-NOV still passes. Date.UTC(2026, 11, 31) is 31
    // December, so treating November as month 11 (1-based) in Date.UTC
    // would accept 31-NOV as a December 31 inflow.
    expect(parseBankDate('31-NOV-26', ['dd-mmm-yy'])).toBeNull();
    expect(parseBankDate('31-Nov-2026', ['dd-mmm-yyyy'])).toBeNull();
    expect(
      parseBankDate('31/11/26 10:15:00', ['dd/mm/yy hh:mm:ss']),
    ).toBeNull();

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '31-NOV-26,31-NOV-26,November 31 inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access.occurredAt).toBeNull();
    expect(access.fingerprint).toBeNull();
    expect(access.error).toContain('Date must use YYYY-MM-DD');

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '31-Nov-2026,REF1,31-Nov-2026,,5.00,1.00,November 31 inflow',
      ].join('\n'),
    );
    expect(gtbank.occurredAt).toBeNull();
    expect(gtbank.fingerprint).toBeNull();
    expect(gtbank.error).toContain('Date must use YYYY-MM-DD');

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '31/11/26 10:15:00,5.00,,November 31 inflow',
      ].join('\n'),
    );
    expect(kuda.occurredAt).toBeNull();
    expect(kuda.fingerprint).toBeNull();
    expect(kuda.error).toContain('Date must use YYYY-MM-DD');
  });
});

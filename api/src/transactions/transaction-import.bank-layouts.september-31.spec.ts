import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda 31 September dates', () => {
  it('rejects 31 September instead of overflowing into October', () => {
    // Distinct from 31-JAN (January has 31 days), 31-APR (overflow to 1 May),
    // 31-JUN (overflow to 1 July), 31-NOV (overflow to 1 December), and
    // 31-DEC (December has 31 days). September never has 31 days.
    // Date.UTC(2026, 8, 31) is 1 October, which would fingerprint a
    // September statement row onto a later debit.
    expect(parseBankDate('31-SEP-26', ['dd-mmm-yy'])).toBeNull();
    expect(parseBankDate('31-Sep-2026', ['dd-mmm-yyyy'])).toBeNull();
    expect(
      parseBankDate('31/09/26 10:15:00', ['dd/mm/yy hh:mm:ss']),
    ).toBeNull();

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '31-SEP-26,31-SEP-26,September 31 inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access.occurredAt).toBeNull();
    expect(access.fingerprint).toBeNull();
    expect(access.error).toContain('Date must use YYYY-MM-DD');

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '31-Sep-2026,REF1,31-Sep-2026,,5.00,1.00,September 31 inflow',
      ].join('\n'),
    );
    expect(gtbank.occurredAt).toBeNull();
    expect(gtbank.fingerprint).toBeNull();
    expect(gtbank.error).toContain('Date must use YYYY-MM-DD');

    const [kuda] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '31/09/26 10:15:00,5.00,,September 31 inflow',
      ].join('\n'),
    );
    expect(kuda.occurredAt).toBeNull();
    expect(kuda.fingerprint).toBeNull();
    expect(kuda.error).toContain('Date must use YYYY-MM-DD');
  });
});

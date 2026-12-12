import { parseBankDate } from './transaction-import.bank-layouts';
import { parseTransactionImport } from './transaction-import.parser';

describe('Access, GTBank, and Kuda overflowing calendar months', () => {
  it('rejects 31 November instead of overflowing into December', () => {
    // Distinct from 32-JAN (January has 31 days) and from 31-FEB (February
    // never has 31). Date.UTC(2026, 10, 31) is 1 December, which would
    // fingerprint a November statement row onto the next month.
    expect(parseBankDate('31-NOV-26', ['dd-mmm-yy'])).toBeNull();
    expect(parseBankDate('31-Nov-2026', ['dd-mmm-yyyy'])).toBeNull();

    const [access] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '31-NOV-26,31-NOV-26,Thirty-day overflow inflow,-,5.00,5.00',
      ].join('\n'),
    );
    expect(access.occurredAt).toBeNull();
    expect(access.fingerprint).toBeNull();
    expect(access.error).toContain('Date must use YYYY-MM-DD');

    const [gtbank] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '31-Nov-2026,REF1,31-Nov-2026,,5.00,1.00,Thirty-day overflow inflow',
      ].join('\n'),
    );
    expect(gtbank.occurredAt).toBeNull();
    expect(gtbank.fingerprint).toBeNull();
    expect(gtbank.error).toContain('Date must use YYYY-MM-DD');
  });

  it('rejects Kuda month 00 and 13 instead of rolling into another year', () => {
    // Distinct from overflowing days 00/32 of January and from 31/04 (April
    // has 30 days). Date.UTC(2026, -1, 15) is 15 December 2025;
    // Date.UTC(2026, 12, 15) is 15 January 2027.
    expect(
      parseBankDate('15/00/26 10:15:00', ['dd/mm/yy hh:mm:ss']),
    ).toBeNull();
    expect(
      parseBankDate('15/13/26 10:15:00', ['dd/mm/yy hh:mm:ss']),
    ).toBeNull();

    const [monthZero] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/00/26 10:15:00,5.00,,Month zero inflow',
      ].join('\n'),
    );
    expect(monthZero.occurredAt).toBeNull();
    expect(monthZero.fingerprint).toBeNull();
    expect(monthZero.error).toContain('Date must use YYYY-MM-DD');

    const [monthThirteen] = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '15/13/26 10:15:00,5.00,,Month thirteen inflow',
      ].join('\n'),
    );
    expect(monthThirteen.occurredAt).toBeNull();
    expect(monthThirteen.fingerprint).toBeNull();
    expect(monthThirteen.error).toContain('Date must use YYYY-MM-DD');
  });
});

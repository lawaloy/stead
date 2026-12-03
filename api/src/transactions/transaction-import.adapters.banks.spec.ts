import { BadRequestException } from '@nestjs/common';
import {
  toCanonicalImportCsv,
  transactionImportAdapters,
} from './transaction-import.adapters';
import { parseTransactionImport } from './transaction-import.parser';

// Fake data in layouts seen in real public statements. See
// docs/transaction-file-import.md for sources and confidence.
describe('Access Bank layout', () => {
  it.each([
    ['Debit (NGN)', 'Credit (NGN)', 'Balance (NGN)'],
    ['Debit', 'Credit', 'Balance'],
  ])(
    'imports Posted Date / Value Date tables with %s',
    (debit, credit, balance) => {
      const csv = [
        `Posted Date,Value Date,Description,${debit},${credit},${balance}`,
        '06-MAR-26,06-MAR-26,Cash deposit,-,"2,000.00","2,000.00"',
        '08-MAR-26,07-MAR-26,Transfer to Ada Test,"1,521.50",----,478.50',
        '29-MAR-26,29-MAR-26,SMS Alert Fee + VAT,7.00,-,471.50',
      ].join('\n');
      expect(
        transactionImportAdapters.find((a) =>
          a.matches(
            csv
              .split('\n')[0]
              .split(',')
              .map((h) => h.toLowerCase()),
          ),
        )?.id,
      ).toBe('bank-access');
      expect(parseTransactionImport(csv)).toEqual([
        expect.objectContaining({
          occurredAt: '2026-03-06T12:00:00.000Z',
          direction: 'in',
          amountKobo: 200_000,
          note: 'Cash deposit',
          error: null,
        }),
        expect.objectContaining({
          occurredAt: '2026-03-08T12:00:00.000Z',
          direction: 'out',
          amountKobo: 152_150,
          note: 'Transfer to Ada Test',
          error: null,
        }),
        expect.objectContaining({
          occurredAt: '2026-03-29T12:00:00.000Z',
          direction: 'out',
          amountKobo: 700,
          error: null,
        }),
      ]);
    },
  );

  it('rejects an impossible or differently formatted date row', () => {
    const rows = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit,Balance',
        '31-FEB-26,31-FEB-26,Impossible,5.00,-,1.00',
        '06/03/2026,06/03/2026,Slashes,5.00,-,1.00',
      ].join('\n'),
    );
    for (const parsed of rows) {
      expect(parsed.fingerprint).toBeNull();
      expect(parsed.error).toContain('Date must use YYYY-MM-DD');
    }
  });

  it('does not match without the Value Date column', () => {
    expect(() =>
      toCanonicalImportCsv(
        'Posted Date,Description,Debit,Credit\n06-MAR-26,Cash,-,5.00',
      ),
    ).toThrow(BadRequestException);
  });

  it('flags a row that fills both debit and credit', () => {
    const [parsed] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit,Credit',
        '06-MAR-26,06-MAR-26,Both,5.00,5.00',
      ].join('\n'),
    );
    expect(parsed.fingerprint).toBeNull();
    expect(parsed.error).toContain('Type must be');
  });
});

describe('GTBank layout', () => {
  it('imports the Excel export with wrapped remarks and blank cells', () => {
    const csv = [
      'Trans. Date,Value. Date,Reference,Debits,Credits,Balance,Originating Branch,Remarks',
      '01-Jun-21,01-Jun-21,0NIPT,,"23,125.00","30,543.27",E- CHANNELS,"TRANSFER BETWEEN CUSTOMERS\n0000142106011707",',
      '01-Jun-21,01-Jun-21,0USAT,500,,"30,043.27",E- CHANNELS,"Airtime Purchase USSD-\n101CT0000"',
      ',,,,,,,Continuation of the remark above',
      '02-Jun-21,02-Jun-21,0NIPU,"1,000.00",,"29,043.27",E- CHANNELS,Outward transfer',
    ].join('\n');
    const rows = parseTransactionImport(csv);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      occurredAt: '2021-06-01T12:00:00.000Z',
      direction: 'in',
      amountKobo: 2_312_500,
      note: 'TRANSFER BETWEEN CUSTOMERS 0000142106011707',
      error: null,
    });
    expect(rows[1]).toMatchObject({
      direction: 'out',
      amountKobo: 50_000,
      note: 'Airtime Purchase USSD- 101CT0000',
    });
    expect(rows[2]).toMatchObject({
      occurredAt: '2021-06-02T12:00:00.000Z',
      amountKobo: 100_000,
    });
  });

  it('imports the older Trans Date / Reference / Value Date / Remarks table', () => {
    const [parsed] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '16-Mar-2017,REF1,16-Mar-2017,449.82,,"1,000.00",Charge',
      ].join('\n'),
    );
    expect(parsed).toMatchObject({
      occurredAt: '2017-03-16T12:00:00.000Z',
      direction: 'out',
      amountKobo: 44_982,
      note: 'Charge',
      error: null,
    });
  });

  it('keeps a dated row without an amount visible as an error', () => {
    const [parsed] = parseTransactionImport(
      [
        'Trans Date,Reference,Value Date,Debit,Credit,Balance,Remarks',
        '16-Mar-17,REF1,16-Mar-17,,,"1,000.00",No amount',
      ].join('\n'),
    );
    expect(parsed.error).toContain('Amount must be a positive naira value');
  });
});

describe('Kuda layout', () => {
  it('finds the table below the account summary and joins To / From', () => {
    const csv = [
      'Statement,,,,,,',
      'Account,3002290130,,,,,',
      'Opening Balance,"₦635,270.00",,,,,',
      ',,,,,,',
      'Date/Time,Money In,Money out,Category,To / From,Description,Balance',
      '01/12/24 08:55:10,"₦160,000.00",,inward transfer,Ada Test/0000000000/Bank,transfer from ada,"₦795,270.00"',
      '01/12/24 08:56:21,,"₦745,010.00",outward transfer,Bola Test/1111111111/Bank,sent from kuda business,"₦50,210.00"',
    ].join('\n');
    expect(parseTransactionImport(csv)).toEqual([
      expect.objectContaining({
        rowNumber: 2,
        occurredAt: '2024-12-01T12:00:00.000Z',
        direction: 'in',
        amountKobo: 16_000_000,
        note: 'Ada Test/0000000000/Bank - transfer from ada',
        error: null,
      }),
      expect.objectContaining({
        direction: 'out',
        amountKobo: 74_501_000,
        note: 'Bola Test/1111111111/Bank - sent from kuda business',
        error: null,
      }),
    ]);
  });

  it('works without To / From and rejects a date-only cell', () => {
    const rows = parseTransactionImport(
      [
        'Date/Time,Money In,Money out,Description',
        '01/12/24 08:55:10,5.00,,Interest',
        '01/12/24,5.00,,Date only',
      ].join('\n'),
    );
    expect(rows[0]).toMatchObject({ note: 'Interest', error: null });
    expect(rows[1].error).toContain('Date must use YYYY-MM-DD');
  });
});

describe('unverified bank layouts stay on the strict path', () => {
  it.each([
    ['Zenith', 'Date Posted,Value Date,Description,Debit,Credit,Balance'],
    ['UBA', 'Trans Date,Value Date,Narration,Chq. No,Debit,Credit,Balance'],
    ['Moniepoint', 'Date,Narration,Reference,Debit,Credit,Balance'],
    ['Opay', 'Trans. Time,Value Date,Description,Debit/Credit(₦),Balance(₦)'],
  ])('%s headers are not claimed by a bank adapter', (_bank, header) => {
    const headers = header.split(',').map((h) => h.toLowerCase());
    expect(
      transactionImportAdapters
        .filter((a) => a.id.startsWith('bank-'))
        .some((a) => a.matches(headers)),
    ).toBe(false);
  });

  it('keeps the provisional adapter rejecting abbreviated-month dates', () => {
    const [parsed] = parseTransactionImport(
      'Value Date,Narration,Debit,Credit\n01-Sep-2026,Salary,,10.00',
    );
    expect(parsed.error).toContain('Date must use YYYY-MM-DD');
  });
});

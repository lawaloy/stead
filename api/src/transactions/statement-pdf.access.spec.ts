import { deflateSync } from 'node:zlib';
import { StatementPdfPool } from './statement-pdf';
import { parseTransactionImport } from './transaction-import.parser';

const pool = new StatementPdfPool({
  concurrency: 2,
  queueLimit: 50,
  queueWaitMs: 10_000,
});
const extractStatementPdf = (bytes?: Buffer) => pool.extract(bytes);
afterAll(() => pool.close());

type Text = [text: string, x: number, y: number];

/** Minimal text-only PDF so the fixtures are fake data, not binary files. */
const pdf = (pages: Text[][]) => {
  const objects: string[] = ['<< /Type /Catalog /Pages 2 0 R >>'];
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  pages.forEach((texts, i) => {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 700 500] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
    );
    const stream = texts
      .map(([t, x, y]) => `BT /F1 8 Tf ${x} ${y} Td (${t}) Tj ET`)
      .join('\n');
    const body = deflateSync(Buffer.from(stream)).toString('latin1');
    objects.push(
      `<< /Length ${body.length} /Filter /FlateDecode >>\nstream\n${body}\nendstream`,
    );
  });
  let out = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = Buffer.byteLength(out, 'latin1');
    out += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets
    .map((o) => `${String(o).padStart(10, '0')} 00000 n \n`)
    .join('');
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
};

const accessHeader = (
  money = ['Debit (NGN)', 'Credit (NGN)', 'Balance (NGN)'],
) =>
  [
    ['Posted Date', 30, 450],
    ['Value Date', 100, 450],
    ['Description', 180, 450],
    [money[0], 380, 450],
    [money[1], 450, 450],
    [money[2], 520, 450],
  ] as Text[];

const accessRow = (
  y: number,
  [posted, value, text, debit, credit, balance]: string[],
): Text[] => [
  [posted, 30, y],
  [value, 100, y],
  [text, 180, y],
  [debit, 380, y],
  [credit, 450, y],
  [balance, 520, y],
];

const rowsOf = async (bytes: Buffer) =>
  parseTransactionImport((await extractStatementPdf(bytes)).csv);

describe('Access Bank PDF layout', () => {
  const page1: Text[] = [
    ...accessHeader(),
    ...accessRow(430, [
      '06-MAR-26',
      '06-MAR-26',
      'Cash deposit',
      '-',
      '5,000.00',
      '5,000.00',
    ]),
    ...accessRow(410, [
      '07-MAR-26',
      '06-MAR-26',
      'Transfer to Ada Test',
      '1,250.00',
      '----',
      '3,750.00',
    ]),
  ];
  const page2: Text[] = [
    ...accessHeader(),
    ...accessRow(430, [
      '29-MAR-26',
      '29-MAR-26',
      'SMS Alert Fee',
      '10.00',
      '-',
      '3,740.00',
    ]),
  ];

  it('reads dated rows across pages with value dates and placeholders', async () => {
    const rows = await rowsOf(pdf([page1, page2]));
    expect(rows).toEqual([
      expect.objectContaining({
        occurredAt: '2026-03-06T12:00:00.000Z',
        direction: 'in',
        amountKobo: 500_000,
        note: 'Cash deposit',
        error: null,
      }),
      expect.objectContaining({
        occurredAt: '2026-03-07T12:00:00.000Z',
        direction: 'out',
        amountKobo: 125_000,
        error: null,
      }),
      expect.objectContaining({
        occurredAt: '2026-03-29T12:00:00.000Z',
        direction: 'out',
        amountKobo: 1_000,
        error: null,
      }),
    ]);
  });

  it('reads the older Debit / Credit headings', async () => {
    const rows = await rowsOf(
      pdf([
        [
          ...accessHeader(['Debit', 'Credit', 'Balance']),
          ...accessRow(430, [
            '25-OCT-24',
            '25-OCT-24',
            'Transfer in',
            '----',
            '12,500.00',
            '12,500.05',
          ]),
        ],
      ]),
    );
    expect(rows[0]).toMatchObject({
      direction: 'in',
      amountKobo: 1_250_000,
      error: null,
    });
  });

  it('matches the same transactions imported as CSV', async () => {
    const [pdfRow] = await rowsOf(pdf([page1]));
    const [csvRow] = parseTransactionImport(
      [
        'Posted Date,Value Date,Description,Debit (NGN),Credit (NGN),Balance (NGN)',
        '06-MAR-26,06-MAR-26,Cash deposit,-,"5,000.00","5,000.00"',
      ].join('\n'),
    );
    expect(pdfRow).toEqual(csvRow);
  });

  it.each([
    [
      'a wrapped description line',
      [...page1, ['continued narration', 180, 400] as Text],
    ],
    [
      'a missing value date',
      [
        ...accessHeader(),
        ['06-MAR-26', 30, 430],
        ['Cash deposit', 180, 430],
        ['5,000.00', 450, 430],
      ] as Text[],
    ],
    [
      'a Zenith-style Date Posted heading',
      page1.map(
        ([t, x, y]) => [t === 'Posted Date' ? 'Date Posted' : t, x, y] as Text,
      ),
    ],
  ])('rejects the whole file for %s', async (_name, page) => {
    await expect(extractStatementPdf(pdf([page]))).rejects.toThrow(
      'layout is not supported',
    );
  });

  it('rejects pages that print different tables', async () => {
    const plain: Text[] = [
      ['Date', 30, 450],
      ['Description', 100, 450],
      ['Debit', 380, 450],
      ['Credit', 450, 450],
      ['2026-03-01', 30, 430],
      ['Salary', 100, 430],
      ['-', 380, 430],
      ['5.00', 450, 430],
    ];
    await expect(extractStatementPdf(pdf([page1, plain]))).rejects.toThrow(
      'layout is not supported',
    );
  });
});

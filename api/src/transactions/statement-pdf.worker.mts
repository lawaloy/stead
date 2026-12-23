import { parentPort } from 'node:worker_threads';
import { getDocumentProxy, getResolvedPDFJS } from 'unpdf';

type Cell = { text: string; x: number; right: number; y: number };
const layoutError =
  'This PDF layout is not supported yet. Use a text-based statement with Date, Description, Debit and Credit columns, or choose a CSV.';
class StatementError extends Error {}
const rejectLayout = (): never => {
  throw new StatementError(layoutError);
};
const dateHeader = /^(?:(?:transaction|posting|value|posted) )?date$/i;
const valueDateHeader = /^value date$/i;
const descriptionHeader = /^(?:description|narration|particulars|details)$/i;
const moneyHeader = /^(debit|credit|balance)(?:\s*\(NGN\))?$/i;
const dateCell =
  /^(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}|\d{1,2}-\d{1,2}-\d{4}|\d{2}-[A-Za-z]{3}-\d{2})$/;
const csvCell = (value: string) => '"' + value.replaceAll('"', '""') + '"';

type Table = { header: string; valueDate: boolean };

function readTable(cells: Cell[], rows: string[], table?: Table): Table {
  const lines: Cell[][] = [];
  for (const cell of cells.sort((a, b) => b.y - a.y)) {
    const last = lines.at(-1);
    if (last && Math.abs(cell.y - last[0].y) <= 2) last.push(cell);
    else lines.push([cell]);
  }
  let headers: Cell[] | undefined;
  let valueDate: Cell | undefined;
  let description = 1;
  let pageRows = 0;
  let layout: Table | undefined;
  for (const line of lines) {
    line.sort((a, b) => a.x - b.x);
    // An optional Value Date column may sit between the date and description.
    const hasValueDate =
      line[1] && valueDateHeader.test(line[1].text) && !!line[2];
    const descriptionAt = hasValueDate ? 2 : 1;
    if (
      dateHeader.test(line[0].text) &&
      line[descriptionAt] &&
      descriptionHeader.test(line[descriptionAt].text)
    ) {
      const labels = line
        .slice(descriptionAt + 1)
        .map((c) => moneyHeader.exec(c.text)?.[1].toLowerCase());
      if (
        labels.includes(undefined) ||
        !labels.includes('debit') ||
        !labels.includes('credit') ||
        new Set(labels).size !== labels.length ||
        line.some((c, i) => i > 0 && c.x <= line[i - 1].right)
      )
        rejectLayout();
      headers = line;
      description = descriptionAt;
      valueDate = hasValueDate ? line[1] : undefined;
      layout = {
        valueDate: hasValueDate,
        header: (hasValueDate
          ? [line[0].text, line[1].text, 'Description', 'Debit', 'Credit']
          : ['Date', 'Description', 'Debit', 'Credit']
        ).join(','),
      };
      // Every page of one statement must print the same kind of table.
      if (table && table.valueDate !== layout.valueDate) rejectLayout();
      continue;
    }
    if (!headers) {
      // Never skip a transaction on a page with an absent or shifted header.
      if (line.some((c) => dateCell.test(c.text)) && line.length >= 3)
        rejectLayout();
      continue;
    }
    if (
      /^page \d+(?: (?:of|\/) \d+)?$/i.test(line.map((c) => c.text).join(' '))
    )
      continue;
    const [date, ...rest] = line;
    if (!dateCell.test(date.text) || Math.abs(date.x - headers[0].x) > 8)
      rejectLayout();
    const text: string[] = [];
    const values = new Map<string, string>();
    let valueDateText: string | undefined;
    const amountHeaders = headers.slice(description + 1);
    for (const c of rest) {
      if (
        valueDate &&
        dateCell.test(c.text) &&
        (Math.abs(c.x - valueDate.x) <= 8 ||
          Math.abs(c.right - valueDate.right) <= 8)
      ) {
        if (valueDateText) rejectLayout();
        valueDateText = c.text;
        continue;
      }
      // Accept left- or right-aligned amounts only when exactly one column
      // matches. A running balance must never be interpreted as a payment.
      const matches = amountHeaders.filter(
        (h) => Math.abs(c.x - h.x) <= 8 || Math.abs(c.right - h.right) <= 8,
      );
      if (matches.length === 1) {
        const key = moneyHeader.exec(matches[0].text)![1].toLowerCase();
        if (values.has(key)) rejectLayout();
        values.set(key, c.text);
      } else if (
        !matches.length &&
        c.x >= headers[description].x - 8 &&
        c.right < amountHeaders[0].x - 8
      ) {
        text.push(c.text);
      } else rejectLayout();
    }
    if (
      !text.length ||
      (!values.has('credit') && !values.has('debit')) ||
      (valueDate && !valueDateText)
    )
      rejectLayout();
    const amount = (key: string) => {
      const value = values.get(key) ?? '';
      return /^(?:-{1,4}|0(?:\.0{1,2})?)$/.test(value) ? '' : value;
    };
    rows.push(
      [
        date.text,
        ...(valueDateText ? [valueDateText] : []),
        text.join(' '),
        amount('debit'),
        amount('credit'),
      ]
        .map(csvCell)
        .join(','),
    );
    if (rows.length > 500)
      throw new StatementError(
        'Choose a statement with at most 500 transactions.',
      );
    pageRows++;
  }
  if (!pageRows || !layout) rejectLayout();
  return layout!;
}
async function extract(bytes: Uint8Array) {
  const pdf = await getDocumentProxy(new Uint8Array(bytes), {
    useSystemFonts: false,
    useWorkerFetch: false,
    stopAtErrors: true,
    verbosity: 0,
    maxImageSize: 1_000_000,
  });
  try {
    if (pdf.numPages > 20)
      throw new StatementError('Choose a PDF with at most 20 pages.');
    const rows: string[] = [];
    let table: Table | undefined;
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      if (page.rotate !== 0) rejectLayout();
      const { items } = await page.getTextContent();
      const cells: Cell[] = [];
      for (const item of items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const transform: unknown[] = item.transform;
        if (
          !transform.every(
            (value): value is number => typeof value === 'number',
          ) ||
          transform.length !== 6
        )
          rejectLayout();
        const [, b, c, , x, y] = transform as number[];
        if (b !== 0 || c !== 0 || !Number.isFinite(x + y + item.width))
          rejectLayout();
        cells.push({ text: item.str.trim(), x, y, right: x + item.width });
      }
      if (!cells.length)
        throw new StatementError(
          'This page has no selectable text. Choose a text-based PDF or CSV.',
        );
      const read = readTable(cells, rows, table);
      table ??= read;
      page.cleanup();
    }
    const csv = [table!.header, ...rows].join('\n');
    if (csv.length > 200_000)
      throw new StatementError(
        'The statement is too large. Export a shorter date range.',
      );
    return csv;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

// The pool sends one statement at a time and keeps this reader alive between
// statements, so pdf.js is loaded and warmed once per reader, not per upload.
async function handle(bytes: Uint8Array) {
  try {
    parentPort!.postMessage({ csv: await extract(bytes) });
  } catch (error) {
    const message =
      error instanceof StatementError
        ? error.message
        : error instanceof Error && error.name === 'PasswordException'
          ? 'This PDF is password-protected. Choose an unlocked copy or a CSV.'
          : 'Unable to read this PDF. Choose a valid text-based PDF or CSV.';
    parentPort!.postMessage({ error: message });
  }
}
await getResolvedPDFJS();
parentPort!.on('message', (bytes: Uint8Array) => void handle(bytes));
parentPort!.postMessage('ready');

import { parentPort, workerData } from 'node:worker_threads';
import { getDocumentProxy } from 'unpdf';

type Cell = { text: string; x: number; right: number; y: number };
const layoutError =
  'This PDF layout is not supported yet. Use a text-based statement with Date, Description, Debit and Credit columns, or choose a CSV.';
class StatementError extends Error {}
const rejectLayout = (): never => {
  throw new StatementError(layoutError);
};
const dateHeader = /^(?:(?:transaction|posting|value) )?date$/i;
const descriptionHeader = /^(?:description|narration|particulars|details)$/i;
const moneyHeader = /^(debit|credit|balance)(?:\s*\(NGN\))?$/i;
const dateCell =
  /^(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}|\d{1,2}-\d{1,2}-\d{4})$/;
const csvCell = (value: string) => '"' + value.replaceAll('"', '""') + '"';

function readTable(cells: Cell[], rows: string[]) {
  const lines: Cell[][] = [];
  for (const cell of cells.sort((a, b) => b.y - a.y)) {
    const last = lines.at(-1);
    if (last && Math.abs(cell.y - last[0].y) <= 2) last.push(cell);
    else lines.push([cell]);
  }
  let headers: Cell[] | undefined;
  let pageRows = 0;
  for (const line of lines) {
    line.sort((a, b) => a.x - b.x);
    if (
      dateHeader.test(line[0].text) &&
      line[1] &&
      descriptionHeader.test(line[1].text)
    ) {
      const labels = line
        .slice(2)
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
    const description: string[] = [];
    const values = new Map<string, string>();
    for (const c of rest) {
      // Accept left- or right-aligned amounts only when exactly one column
      // matches. A running balance must never be interpreted as a payment.
      const matches = headers
        .slice(2)
        .filter(
          (h) => Math.abs(c.x - h.x) <= 8 || Math.abs(c.right - h.right) <= 8,
        );
      if (matches.length === 1) {
        const key = moneyHeader.exec(matches[0].text)![1].toLowerCase();
        if (values.has(key)) rejectLayout();
        values.set(key, c.text);
      } else if (
        !matches.length &&
        c.x >= headers[1].x - 8 &&
        c.right < headers[2].x - 8
      ) {
        description.push(c.text);
      } else rejectLayout();
    }
    if (!description.length || (!values.has('credit') && !values.has('debit')))
      rejectLayout();
    const amount = (key: string) => {
      const value = values.get(key) ?? '';
      return /^(?:-|0(?:\.0{1,2})?)$/.test(value) ? '' : value;
    };
    rows.push(
      [date.text, description.join(' '), amount('debit'), amount('credit')]
        .map(csvCell)
        .join(','),
    );
    if (rows.length > 501)
      throw new StatementError(
        'Choose a statement with at most 500 transactions.',
      );
    pageRows++;
  }
  if (!pageRows) rejectLayout();
}

async function extract() {
  const pdf = await getDocumentProxy(new Uint8Array(workerData as Uint8Array), {
    useSystemFonts: false,
    useWorkerFetch: false,
    stopAtErrors: true,
    verbosity: 0,
    maxImageSize: 1_000_000,
  });
  try {
    if (pdf.numPages > 20)
      throw new StatementError('Choose a PDF with at most 20 pages.');
    const rows = ['Date,Description,Debit,Credit'];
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
      readTable(cells, rows);
      page.cleanup();
    }
    const csv = rows.join('\n');
    if (csv.length > 200_000)
      throw new StatementError(
        'The statement is too large. Export a shorter date range.',
      );
    return csv;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

try {
  parentPort!.postMessage({ csv: await extract() });
} catch (error) {
  const message =
    error instanceof StatementError
      ? error.message
      : error instanceof Error && error.name === 'PasswordException'
        ? 'This PDF is password-protected. Choose an unlocked copy or a CSV.'
        : 'Unable to read this PDF. Choose a valid text-based PDF or CSV.';
  parentPort!.postMessage({ error: message });
}

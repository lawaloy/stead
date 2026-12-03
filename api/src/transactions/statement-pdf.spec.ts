import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractStatementPdf } from './statement-pdf';
import { parseTransactionImport } from './transaction-import.parser';

describe('PDF statement extraction', () => {
  const fixtures = join(__dirname, '../../../mobile/.maestro/fixtures');
  it('preserves amounts, directions and fingerprints across pages and formats', async () => {
    const { csv } = await extractStatementPdf(
      readFileSync(join(fixtures, 'statement.pdf')),
    );
    const rows = parseTransactionImport(csv);
    expect(rows.slice(0, 2)).toEqual(
      parseTransactionImport(
        readFileSync(join(fixtures, 'statement.csv'), 'utf8'),
      ),
    );
    expect(rows).toHaveLength(3);
    expect(rows[2]).toMatchObject({
      note: 'Statement transport',
      direction: 'out',
      amountKobo: 1_200_000,
      error: null,
    });
  });
  it.each([
    ['locked', 'password-protected'],
    ['scan', 'no selectable text'],
    ['unsupported', 'layout is not supported'],
  ])(
    'rejects the entire %s PDF with a customer-facing reason',
    async (name, message) => {
      const bytes = readFileSync(
        join(__dirname, '../../test/fixtures/statement-pdf', name + '.pdf'),
      );
      await expect(extractStatementPdf(bytes)).rejects.toThrow(message);
    },
  );
  it('rejects corrupt data without returning parser internals', async () => {
    await expect(
      extractStatementPdf(Buffer.from('%PDF-broken')),
    ).rejects.toThrow('Unable to read this PDF');
  });
});

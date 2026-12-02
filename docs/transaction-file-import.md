# Transaction File Import

<details open>
<summary><strong>Show or hide document contents</strong></summary>

## Purpose

Transaction file import is the first automatic financial-data ingestion slice.
It reduces repetitive manual entry without requiring Stead to hold bank
credentials or depend on a bank-connectivity provider.

This first release accepts a bounded Stead CSV format. A provisional
debit/credit statement layout is also accepted when the Stead columns are
absent (see below). Branded Nigerian bank adapters remain discovery work until
consented customer samples validate institution-specific exports. The pilot
also accepts text-based PDF statements with the table layout below.

## PDF pilot

In Activity, open **Import statement** and choose **Choose PDF file**. Pick an
unlocked naira statement with selectable text. The authenticated API reads the
file in memory and returns its transaction table. Review the dates, descriptions,
directions and amounts before confirming. Stead applies the same row selection,
goal linking and duplicate checks to both formats.

The pilot supports up to 4 MiB, 20 pages and 500 transactions per PDF. Each
page must have a transaction table with a date column followed by a description
or narration, separate debit and credit columns, and an optional balance.
Each transaction must occupy one line, with amounts aligned to their column
headings. Running balances are excluded from the imported amounts. A page
with an unsupported layout rejects the entire file. Scans, rotated tables,
wrapped rows and password-protected statements are outside the pilot layout.

## CSV format

### Stead canonical

The first row must contain these case-insensitive column names. They may appear
in any order and the file may contain additional columns:

| Column        | Accepted value                                          |
| ------------- | ------------------------------------------------------- |
| `date`        | An unambiguous calendar date in `YYYY-MM-DD` format     |
| `description` | A non-empty description of at most 280 characters       |
| `amount`      | A positive naira amount with at most two decimal places |
| `type`        | `income`, `expense`, `credit`, `debit`, `in`, or `out`  |

Amounts may include `NGN` or `₦` and comma separators when the CSV field is
quoted. For example:

```csv
date,description,amount,type
2026-09-01,Salary,"NGN 250,000.00",credit
2026-09-02,Groceries,12500.50,debit
```

### Provisional debit/credit layout

If the Stead columns are not present, the API may adapt a common statement
shape that uses separate debit and credit amount columns. This adapter is
**provisional** and is not claimed as support for any specific bank brand.

Accepted case-insensitive headers (any order; extras allowed):

| Role        | Accepted column names                                       |
| ----------- | ----------------------------------------------------------- |
| Date        | `date`, `transaction date`, `value date`, or `posting date` |
| Description | `description`, `narration`, `particulars`, or `details`     |
| Debit       | `debit`                                                     |
| Credit      | `credit`                                                    |

Dates may be `YYYY-MM-DD`, `DD/MM/YYYY`, or `DD-MM-YYYY`. A row must fill
exactly one of debit or credit. When both Stead and debit/credit columns are
present, Stead wins.

Files are limited to 200,000 characters and 500 transaction rows. The API JSON
parser has a bounded 1 MB request limit so the contract maximum, JSON escaping,
and multibyte descriptions can be accepted without opening an unrestricted
request-body surface.

## Customer flow

1. The customer chooses a CSV or PDF file on Android, iOS, or web.
2. Mobile sends the CSV or extracted PDF table for preview. Nothing is persisted during this step.
3. The preview shows valid rows, row-level corrections, and transactions that
   were already imported. Valid non-duplicates are selected by default.
4. The customer may remove rows and optionally link all selected transactions
   to their active goal.
5. Confirmation reparses the submitted table on the API. The client cannot turn an
   invalid preview row into a write by modifying normalized fields.
6. PostgreSQL inserts the selected rows and skips import duplicates atomically.
   The activity list and dashboard are then refreshed.

## Duplicate behavior

Each valid row receives a deterministic fingerprint derived from its normalized
date, direction, amount, description, and occurrence number among identical
rows in the same file. The database enforces uniqueness per customer.

This means:

- retrying the same file does not double-count its transactions;
- matching transactions from a PDF and a CSV share the same fingerprint when
  their normalized fields and occurrence numbers match;
- two identical legitimate rows in one file remain distinct;
- another customer can import the same statement-shaped data independently;
- manually entered transactions are not guessed to be duplicates;
- deleting an imported transaction permits a later re-import.

## Data and security boundaries

- Extraction, preview and confirmation require authentication. Goal ownership
  is checked when a goal is supplied.
- The server processes the original PDF or CSV in memory. Only the transaction
  table is returned from PDF extraction. Raw files are never stored by the API.
- Only confirmed, normalized transaction fields and the non-reversible
  fingerprint are persisted.
- Invalid rows are never partially written.
- The API never accepts a client-supplied amount, direction, date, or
  fingerprint during confirmation; it derives them again from the CSV.

## Remaining discovery

- Validate the canonical CSV template with launch customers.
- For a pilot walkthrough, first ask which formats the customer can actually
  export. If they can export CSV and agree to share a sample, ask for headers
  and a few anonymized or invented rows that retain the original delimiter,
  quoting, date format, and debit/credit conventions. Omit names, account
  numbers, references, and real balances. Keep customer files out of Git and CI.
  Compare the customer's expected rows, directions, and amounts with the
  preview, then confirm a selection and check the goal total and repeat import.
  For PDF, have the customer use their export directly and compare the preview
  against the original. Record the bank, export channel, format, and whether
  the expected rows matched. If the layout fails, record the reason shown.
  Use the customer's own device for the walkthrough. Request a redacted layout
  example for follow-up only with consent. Record Excel-only exports for future discovery.
- Validate the provisional debit/credit adapter against consented customer
  samples before labeling any institution-specific export as supported.
- Collect representative exports from target Nigerian banks with explicit
  customer consent and build branded adapters only for validated formats.
- Decide whether direct bank connectivity provides enough additional value to
  justify provider consent, account-linking, synchronization, and reconciliation
  complexity.
- Add category suggestions only after the imported-description quality is
  understood; this release preserves descriptions but does not infer categories.

</details>

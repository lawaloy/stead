# Transaction File Import

<details open>
<summary><strong>Show or hide document contents</strong></summary>

## Purpose

Transaction file import is the first automatic financial-data ingestion slice.
It reduces repetitive manual entry without requiring Stead to hold bank
credentials or depend on a bank-connectivity provider.

This first release accepts a bounded Stead CSV format. A provisional
debit/credit statement layout is also accepted when the Stead columns are
absent (see below). A few branded Nigerian bank layouts that were confirmed from
real, publicly available statements are also accepted (see Supported bank
layouts). Other banks remain discovery work until consented customer samples
validate their exports. The pilot also accepts text-based PDF statements with
the table layout below.

## PDF pilot

In Activity, open **Import statement** and choose **Choose PDF file**. Pick an
unlocked naira statement with selectable text. The authenticated API reads the
file in memory and returns its transaction table. Review the dates, descriptions,
directions and amounts before confirming. Stead applies the same row selection,
goal linking and duplicate checks to both formats.

The pilot supports up to 4 MiB, 20 pages and 500 transactions per PDF. Each
page must have a transaction table with a date column followed by an optional Value Date column, a description
or narration, separate debit and credit columns, and an optional balance.
Every page must print the same kind of table.
Each transaction must occupy one line, with amounts aligned to their column
headings. Running balances are excluded from the imported amounts. A page
with an unsupported layout rejects the entire file. Scans, rotated tables,
wrapped rows and password-protected statements are outside the pilot layout.

## Supported bank layouts

A bank layout is accepted only when every column it needs is present and its
dates match the format seen in real statements. Anything else falls through to
the provisional adapter or is rejected. Dates that do not match the layout
reject only that row. Confidence: **verified** means seen in real statements or
exports published by customers; **unverified** means only third-party
descriptions or synthetic fixtures were found, so no adapter exists.

| Bank        | Accepted file             | Columns                                                                                                                                                                | Dates and amounts                                                                    | Status               | Confidence      |
| ----------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------- | --------------- |
| Access Bank | PDF; same table as CSV    | Posted Date, Value Date, Description, Debit (NGN) or Debit, Credit (NGN) or Credit, Balance                                                                            | `DD-MMM-YY`; unused cell is `-` or `----`                                            | Supported            | Verified        |
| GTBank      | CSV or spreadsheet export | Trans. Date, Value. Date, Reference, Debits, Credits, Balance, Originating Branch, Remarks (older: Trans Date, Reference, Value Date, Debit, Credit, Balance, Remarks) | `DD-Mon-YY` (also `DD-Mon-YYYY`); unused cell empty; remarks may wrap                | Supported (CSV only) | Verified        |
| Kuda        | Excel export saved as CSV | Date/Time, Money In, Money out, Category, To / From, Description, Balance                                                                                              | `DD/MM/YY HH:MM:SS`; amounts like `₦160,000.00`; table sits below an account summary | Supported (CSV only) | Verified        |
| Opay        | PDF                       | Trans. Time, Value Date, Description, Debit/Credit(₦), Balance(₦), Channel, Transaction Reference, Counterparty                                                        | `05 Aug 2025`; one signed amount such as `+5,472.00` or `-5,472.00`                  | Not supported yet    | Layout verified |
| Zenith      | PDF                       | Date Posted, Value Date, Description, Debit, Credit, Balance                                                                                                           | Row format not seen                                                                  | Not supported        | Unverified      |
| UBA         | PDF                       | Trans Date, Value Date, Narration, Chq. No, Debit, Credit, Balance                                                                                                     | Row format not seen in a real statement                                              | Not supported        | Unverified      |
| First Bank  | PDF                       | Tran Date, Value Date, Narration, Chq. No, Debit, Credit, Balance                                                                                                      | Not seen                                                                             | Not supported        | Unverified      |
| Moniepoint  | PDF                       | Date, Narration, Reference, Debit, Credit, Balance                                                                                                                     | `DD/MM/YYYY` only from a snippet                                                     | Not supported        | Unverified      |
| PalmPay     | PDF                       | No published sample found                                                                                                                                              | -                                                                                    | Not supported        | Unverified      |

Why some verified layouts are CSV only: GTBank prints Remarks after Balance and
wraps references, Kuda wraps rows and splits dates across lines, and Opay wraps
almost every description and needs a signed single amount column. The PDF
reader rejects those files instead of guessing. Access Bank rows that wrap onto
a second line are rejected the same way. For bank layouts, preview row numbers
count transaction rows after the header; blank rows and rows with no date and
no amount (wrapped remarks) are skipped.

Sources (all public, checked December 2026):

- Access Bank: real statements on Scribd,
  [1074008384](https://www.scribd.com/document/1074008384/Statement-1970774458-20260724210400),
  [814590460](https://www.scribd.com/document/814590460/EMMANUEL-EKENE-ZERGIUS-1888039746-20241028091831) and
  [927124969](https://www.scribd.com/document/927124969/BALASTATEMENT-1).
- GTBank: a real 1,396-row CSV statement,
  [azeezat123/Bank-statement-Analysis](https://github.com/azeezat123/Bank-statement-Analysis),
  and a real 2017 statement header,
  [Scribd 696832116](https://www.scribd.com/document/696832116/customer-bank-statement-template).
  The four-digit year follows
  [statement-kit](https://github.com/Ahdeyyy/statement-kit) fixtures, which
  are synthetic copies of real layouts.
- Kuda: real statements on Scribd,
  [878529181](https://www.scribd.com/document/878529181/Customer-Statement),
  [1001624317](https://www.scribd.com/document/1001624317/Kuda) and
  [983301097](https://www.scribd.com/document/983301097/Customer-Statement),
  and a script that reads the Excel export,
  [prettyirrelevant gist](https://gist.github.com/prettyirrelevant/5e554d033e0c34079c8eb0b3f95600ae).
- Opay: real statements on Scribd,
  [947802053](https://www.scribd.com/document/947802053/JOSEPHINE-OCHANYA-AGBO-9077049508-20251002124934)
  and [866899051](https://www.scribd.com/document/866899051/OLUSEGUN-BAYODE-SOKUNBI-8166190252-20250421163535).
- Zenith, UBA, First Bank, Moniepoint: only third-party converter pages and
  open-source synthetic fixtures, for example
  [StatementEasy Zenith](https://statementeasy.com/banks/zenith-bank),
  [StatementEasy UBA](https://statementeasy.com/banks/uba) and
  [StatementEasy Moniepoint](https://statementeasy.com/banks/moniepoint).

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

## Pilot walkthrough checklist

Run each session on the customer's own device with their own export. Export
menus change, so the steps below are starting points that have not been
confirmed with the banks; note what the customer actually clicks.

| Bank        | Export to ask for                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------- |
| Access Bank | PDF statement from internet banking or the AccessMore app, emailed or downloaded. Not a scan or photo.        |
| GTBank      | Spreadsheet or CSV statement from internet banking or the app; save spreadsheets as CSV. Keep the header row. |
| Kuda        | Excel statement from the app or web, then Save As CSV. The account summary above the table can stay.          |
| Others      | Ask what they can export, record the format and headings, and do not promise support.                         |

For each session:

1. Open **Import statement** and pick the file. Record the bank, device, export
   channel and format.
2. Compare the preview with the original: count of rows, the first and last
   dates, and three amounts with their directions.
3. Record any rejection message exactly as shown and whether the customer
   understood it.
4. Confirm a selection, check the goal total and repeat the import to see that
   duplicates are skipped.
5. Ask for a redacted layout example for follow-up only with consent.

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
- Confirm the supported bank layouts above on customers' own devices, and
  re-check them when a bank changes its export.
- Collect representative exports from target Nigerian banks with explicit
  customer consent and build branded adapters only for validated formats.
- Decide whether direct bank connectivity provides enough additional value to
  justify provider consent, account-linking, synchronization, and reconciliation
  complexity.
- Add category suggestions only after the imported-description quality is
  understood; this release preserves descriptions but does not infer categories.

</details>

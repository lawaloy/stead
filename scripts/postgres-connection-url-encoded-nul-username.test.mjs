import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded NUL in the username is not treated as a C-string terminator', () => {
  // Distinct from encoded NUL in the password (p%00ss), encoded tab in
  // the password (%09, field separator), encoded CR (%0D, line
  // terminator), encoded newline (%0A, line feed), encoded caret (%5E,
  // cmd.exe escape), and encoded bang (%21, bash history). u%00ser is a
  // username containing a NUL. libpq is C: decode-then-re-encode would
  // emit a literal NUL that truncates the connection string at `u`,
  // dropping `ser` and sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%00ser:p@h/db?sslmode=require').url,
    'postgresql://u%00ser:p@h/db?sslmode=require',
  );
});

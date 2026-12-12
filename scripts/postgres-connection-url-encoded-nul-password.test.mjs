import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded NUL in the password is not treated as a C-string terminator', () => {
  // Distinct from encoded tab (%09, field separator), encoded CR (%0D, line
  // terminator), encoded newline (%0A, line feed), encoded space (%20),
  // encoded + (%2B), and encoded % (%25). p%00ss is a password containing a
  // NUL. libpq is C: decode-then-re-encode would emit a literal NUL that
  // truncates the connection string at `p`, dropping `ss` and sslmode.
  // The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%00ss@h/db?sslmode=require').url,
    'postgresql://u:p%00ss@h/db?sslmode=require',
  );
});

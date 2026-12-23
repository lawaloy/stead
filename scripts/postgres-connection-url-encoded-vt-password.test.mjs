import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded vertical tab in the password is not treated as whitespace', () => {
  // Distinct from encoded tab in the password (p%09ss, field separator),
  // encoded form feed in the username (u%0Cser, ECMAScript \s), encoded
  // CR in the username (u%0Dser, line terminator), encoded newline in
  // the username (u%0Aser, line feed), and encoded NUL in the password
  // (%00, C-string terminator). p%0Bss is a password containing VT.
  // C isspace(), Python str.split, and some .pgpass / URI line readers
  // treat vertical tab as whitespace: decode-then-re-encode would emit a
  // literal VT that splits the URL after `p`, dropping `ss` and sslmode
  // onto the next field. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%0Bss@h/db?sslmode=require').url,
    'postgresql://u:p%0Bss@h/db?sslmode=require',
  );
});

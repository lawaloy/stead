import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded tab in the username is not treated as a field separator', () => {
  // Distinct from encoded tab in the password (p%09ss, field separator),
  // encoded vertical tab in the password (p%0Bss, C isspace), encoded
  // form feed in the username (u%0Cser, ECMAScript \s), encoded CR in
  // the username (u%0Dser, line terminator), encoded newline in the
  // username (u%0Aser, line feed), and encoded space in the username
  // (%20, IFS split). u%09ser is a username containing a tab. HTTP
  // headers, .pgpass, TSV, and unquoted libpq keyword/value are tab-
  // delimited: decode-then-re-encode would emit a literal tab that
  // splits the URL after `u`, dropping `ser` and sslmode onto the next
  // field. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%09ser:p@h/db?sslmode=require').url,
    'postgresql://u%09ser:p@h/db?sslmode=require',
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded vertical tab in the username is not treated as whitespace', () => {
  // Distinct from encoded vertical tab in the password (p%0Bss, C
  // isspace), encoded tab in the username (u%09ser, field separator),
  // encoded form feed in the username (u%0Cser, ECMAScript \s), encoded
  // CR in the username (u%0Dser, line terminator), and encoded newline
  // in the username (u%0Aser, line feed). u%0Bser is a username
  // containing VT. C isspace(), Python str.split, and some .pgpass /
  // URI line readers treat vertical tab as whitespace: decode-then-re-
  // encode would emit a literal VT that splits the URL after `u`,
  // dropping `ser` and sslmode onto the next field. The bytes stay
  // encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%0Bser:p@h/db?sslmode=require').url,
    'postgresql://u%0Bser:p@h/db?sslmode=require',
  );
});

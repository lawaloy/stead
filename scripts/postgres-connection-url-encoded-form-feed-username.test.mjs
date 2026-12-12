import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded form feed in the username is not treated as whitespace', () => {
  // Distinct from encoded newline in the username (u%0Aser, line feed),
  // encoded newline in the password (p%0Ass), encoded CR in the password
  // (%0D, carriage return), encoded tab in the password (%09, field
  // separator), encoded NUL in the username (%00, C-string terminator),
  // and encoded space in the username (%20, IFS split). u%0Cser is a
  // username containing FF. ECMAScript \s, C isspace(), Python str.split,
  // and some .pgpass / URI line readers treat form feed as whitespace:
  // decode-then-re-encode would emit a literal FF that splits the URL
  // after `u`, dropping `ser` and sslmode onto the next field. The bytes
  // stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%0Cser:p@h/db?sslmode=require').url,
    'postgresql://u%0Cser:p@h/db?sslmode=require',
  );
});

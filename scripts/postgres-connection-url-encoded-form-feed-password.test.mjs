import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded form feed in the password is not treated as whitespace', () => {
  // Distinct from encoded form feed in the username (u%0Cser, ECMAScript
  // \s), encoded vertical tab in the password (p%0Bss, C isspace),
  // encoded tab in the password (p%09ss, field separator), encoded
  // newline in the password (p%0Ass, line feed), and encoded CR in the
  // password (p%0Dss, carriage return). p%0Css is a password containing
  // FF. C isspace(), Python str.split, and some .pgpass / URI line
  // readers treat form feed as whitespace: decode-then-re-encode would
  // emit a literal FF that splits the URL after `p`, dropping `ss` and
  // sslmode onto the next field. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%0Css@h/db?sslmode=require').url,
    'postgresql://u:p%0Css@h/db?sslmode=require',
  );
});

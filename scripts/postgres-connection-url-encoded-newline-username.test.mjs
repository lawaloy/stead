import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded newline in the username is not treated as a line break', () => {
  // Distinct from encoded newline in the password (p%0Ass, line feed),
  // encoded CR in the password (%0D, carriage return), encoded tab in
  // the password (%09, field separator), encoded NUL in the username
  // (%00, C-string terminator), and encoded space in the username
  // (%20, IFS split). u%0Aser is a username containing LF. libpq is C
  // and .pgpass / connection URIs are line-oriented: decode-then-re-
  // encode would emit a literal newline that splits the URL after `u`,
  // dropping `ser` and sslmode onto the next line. The bytes stay
  // encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%0Aser:p@h/db?sslmode=require').url,
    'postgresql://u%0Aser:p@h/db?sslmode=require',
  );
});

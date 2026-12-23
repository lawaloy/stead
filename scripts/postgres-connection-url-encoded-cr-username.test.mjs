import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded carriage return in the username is not treated as a line break', () => {
  // Distinct from encoded CR in the password (p%0Dss, carriage return),
  // encoded newline in the username (u%0Aser, line feed), encoded
  // newline in the password (p%0Ass), encoded form feed in the username
  // (%0C, whitespace), encoded tab in the password (%09, field
  // separator), encoded NUL in the username (%00, C-string terminator),
  // and encoded space in the username (%20, IFS split). u%0Dser is a
  // username containing CR. HTTP headers, .pgpass, .env, and libpq
  // connection URIs are CR/LF line-oriented: decode-then-re-encode
  // would emit a literal CR that splits the URL after `u`, dropping
  // `ser` and sslmode onto the next header or field. The bytes stay
  // encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%0Dser:p@h/db?sslmode=require').url,
    'postgresql://u%0Dser:p@h/db?sslmode=require',
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded left brace in the password is not treated as brace expansion', () => {
  // Distinct from encoded { in the username (u%7Bser, URI-template /
  // brace-expansion opener), encoded } in the username (u%7Dser,
  // closer), encoded | in the password (p%7Css, pipe / alternate host),
  // encoded < in the password (p%3Css, stdin redirection), and encoded
  // * in the username (u%2Aser, glob). p%7Bss is a password containing
  // {. Decoding then interpolating the URL into a POSIX shell would
  // brace-expand `{ss@h/db?sslmode=require}`, truncating that path and
  // dropping sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%7Bss@h/db?sslmode=require').url,
    'postgresql://u:p%7Bss@h/db?sslmode=require',
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded right brace in the password is not treated as brace expansion', () => {
  // Distinct from encoded } in the username (u%7Dser, URI-template /
  // brace-expansion closer), encoded { in the password (p%7Bss, opener),
  // encoded { in the username (u%7Bser), encoded | in the password
  // (p%7Css, pipe / alternate host), and encoded * in the username
  // (u%2Aser, glob). p%7Dss is a password containing }. Decoding then
  // interpolating the URL into a POSIX shell that had already opened a
  // `{` elsewhere would brace-expand through `}`, truncating that path
  // and dropping sslmode. A closer-only sanitizer that locked `{` in
  // userinfo would still miss }. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%7Dss@h/db?sslmode=require').url,
    'postgresql://u:p%7Dss@h/db?sslmode=require',
  );
});

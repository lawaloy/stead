import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded tilde in the username is not treated as home-directory expansion', () => {
  // Distinct from encoded tilde in the password (p%7Ess, home
  // expansion), encoded $ (%24, POSIX parameter), encoded bang (%21,
  // history expansion), encoded backtick (%60, command substitution),
  // encoded < (%3C, input redirection), encoded > (%3E, output
  // redirection), encoded | (%7C, pipe), encoded * (%2A, glob), encoded
  // ( (%28, grouping opener), and encoded ) (%29, grouping closer).
  // u%7Eser is a username containing ~. RFC 3986 leaves ~ unreserved, so
  // decode-then-re-encode would emit literal ~; interpolating that into
  // a POSIX shell would expand ~ser as a home directory and drop
  // sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%7Eser:p@h/db?sslmode=require').url,
    'postgresql://u%7Eser:p@h/db?sslmode=require',
  );
});

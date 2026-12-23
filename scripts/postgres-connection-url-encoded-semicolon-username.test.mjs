import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded ; in the username is not treated as a parameter separator', () => {
  // Distinct from encoded ; in the password (p%3Bss), encoded / (%2F,
  // path), encoded # (%23, fragment), encoded : (%3A, userinfo
  // user/password), encoded @ (%40, userinfo/host), encoded ? (%3F,
  // query), and encoded & (%26, query pair). u%3Bser is a username
  // containing ;. JDBC, some CGI parsers, and matrix URIs treat ; as a
  // parameter separator; decoding before split would cut
  // `postgresql://u` from `ser:p@h/db?sslmode=require` and drop sslmode.
  // The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%3Bser:p@h/db?sslmode=require').url,
    'postgresql://u%3Bser:p@h/db?sslmode=require',
  );
});

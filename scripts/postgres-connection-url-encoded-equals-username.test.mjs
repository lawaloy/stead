import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded = in the username is not treated as a parameter assignment', () => {
  // Distinct from encoded = in the password (p%3Dss), encoded ; (%3B,
  // JDBC/CGI parameter separator), encoded / (%2F, path), encoded #
  // (%23, fragment), encoded : (%3A, userinfo user/password), encoded @
  // (%40, userinfo/host), encoded ? (%3F, query), and encoded & (%26,
  // query pair). u%3Dser is a username containing =. Decoding then
  // splitting on = would cut `postgresql://u` from
  // `ser:p@h/db?sslmode=require` and inject a query assignment before
  // libpq sees it. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%3Dser:p@h/db?sslmode=require').url,
    'postgresql://u%3Dser:p@h/db?sslmode=require',
  );
});

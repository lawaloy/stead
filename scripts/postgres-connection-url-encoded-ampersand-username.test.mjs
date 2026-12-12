import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded & in the username is not treated as a query separator', () => {
  // Distinct from encoded & in the password (p%26ss), encoded & inside a
  // kept libpq options value, encoded ; (%3B, JDBC/CGI parameter
  // separator), encoded = (%3D, assignment), encoded / (%2F, path),
  // encoded # (%23, fragment), encoded : (%3A, userinfo user/password),
  // and encoded @ (%40, userinfo/host). u%26ser is a username containing
  // &. Decoding then splitting on & would cut `postgresql://u` from
  // `ser:p@h/db?sslmode=require` and drop sslmode before libpq sees it.
  // The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%26ser:p@h/db?sslmode=require').url,
    'postgresql://u%26ser:p@h/db?sslmode=require',
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded space in the username is not turned into a plus', () => {
  // Distinct from encoded space in the password (p%20ss), encoded space in
  // an sslaccept value, encoded + (%2B, a literal plus), encoded & (%26,
  // query separator), encoded ; (%3B, JDBC/CGI parameter separator),
  // encoded = (%3D, assignment), encoded / (%2F, path), encoded # (%23,
  // fragment), encoded : (%3A, userinfo user/password), and encoded @
  // (%40, userinfo/host). u%20ser is a username containing a space.
  // URLSearchParams re-serialization turns %20 into +, and libpq does not
  // decode + as space, so the username would change before libpq sees it.
  // The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%20ser:p@h/db?sslmode=require').url,
    'postgresql://u%20ser:p@h/db?sslmode=require',
  );
});

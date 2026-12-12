import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded + in the username is not treated as a form-urlencoded space', () => {
  // Distinct from encoded + in the password (p%2Bss), encoded space in the
  // username (u%20ser, which URLSearchParams would turn into +), encoded
  // space in the password (p%20ss), encoded & (%26, query separator),
  // encoded ; (%3B, JDBC/CGI parameter separator), encoded = (%3D,
  // assignment), encoded / (%2F, path), encoded # (%23, fragment), encoded
  // : (%3A, userinfo user/password), and encoded @ (%40, userinfo/host).
  // u%2Bser is a username containing a literal plus. Form-urlencoded
  // decoding treats + as space; decoding %2B then treating the plus as a
  // space, or re-serializing through URLSearchParams, would change the
  // username to "u ser" before libpq sees it. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%2Bser:p@h/db?sslmode=require').url,
    'postgresql://u%2Bser:p@h/db?sslmode=require',
  );
});

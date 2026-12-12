import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded % in the username is not double-decoded', () => {
  // Distinct from encoded percent in the password (p%25ss), encoded comma
  // in the username (u%2Cser, failover-host separator), encoded + (%2B,
  // form-urlencoded space), encoded space (%20), encoded & (%26, query
  // separator), encoded ; (%3B, JDBC/CGI parameter separator), encoded =
  // (%3D, assignment), encoded / (%2F, path), encoded # (%23, fragment),
  // encoded : (%3A, userinfo user/password), and encoded @ (%40,
  // userinfo/host). u%25ser is a username containing %. decodeURIComponent
  // twice would turn %2540 into @ and inject a userinfo delimiter before
  // libpq sees it. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%25ser:p@h/db?sslmode=require').url,
    'postgresql://u%25ser:p@h/db?sslmode=require',
  );
});

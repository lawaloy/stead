import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded double quote in the username is not treated as a quoted-string terminator', () => {
  // Distinct from encoded quote in the password (p%22ss), encoded percent
  // in the username (u%25ser, double-decode), encoded comma in the
  // username (u%2Cser, failover-host separator), encoded + (%2B,
  // form-urlencoded space), encoded space (%20), encoded & (%26, query
  // separator), encoded ; (%3B, JDBC/CGI parameter separator), encoded =
  // (%3D, assignment), encoded / (%2F, path), encoded # (%23, fragment),
  // encoded : (%3A, userinfo user/password), and encoded @ (%40,
  // userinfo/host). u%22ser is a username containing ". Decoding then
  // wrapping the URL in double quotes would terminate the quoted string at
  // the username and inject a following host. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%22ser:p@h/db?sslmode=require').url,
    'postgresql://u%22ser:p@h/db?sslmode=require',
  );
});

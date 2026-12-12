import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded backslash in the username is not treated as an escape', () => {
  // Distinct from encoded backslash in the password (p%5Css), encoded
  // apostrophe in the username (u%27ser, POSIX/SQL quoted-string
  // terminator), encoded double quote in the username (u%22ser), encoded
  // percent in the username (u%25ser, double-decode), encoded comma in
  // the username (u%2Cser, failover-host separator), encoded + (%2B,
  // form-urlencoded space), encoded space (%20), encoded & (%26, query
  // separator), encoded ; (%3B, JDBC/CGI parameter separator), encoded =
  // (%3D, assignment), encoded / (%2F, path), encoded # (%23, fragment),
  // encoded : (%3A, userinfo user/password), and encoded @ (%40,
  // userinfo/host). u%5Cser is a username containing a backslash.
  // Decoding then interpolating the URL into JSON, C, a Windows path, or
  // a quoted shell string would treat \s as an escape and drop or rewrite
  // the following byte. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%5Cser:p@h/db?sslmode=require').url,
    'postgresql://u%5Cser:p@h/db?sslmode=require',
  );
});

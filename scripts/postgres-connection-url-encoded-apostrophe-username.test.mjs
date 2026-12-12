import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded apostrophe in the username is not treated as a quoted-string terminator', () => {
  // Distinct from encoded apostrophe in the password (p%27ss), encoded
  // double quote in the username (u%22ser, double-quoted terminator),
  // encoded percent in the username (u%25ser, double-decode), encoded
  // comma in the username (u%2Cser, failover-host separator), encoded +
  // (%2B, form-urlencoded space), encoded space (%20), encoded & (%26,
  // query separator), encoded ; (%3B, JDBC/CGI parameter separator),
  // encoded = (%3D, assignment), encoded / (%2F, path), encoded # (%23,
  // fragment), encoded : (%3A, userinfo user/password), and encoded @
  // (%40, userinfo/host). u%27ser is a username containing '. Decoding
  // then wrapping the URL in POSIX single quotes, or interpolating it
  // into SQL, would terminate the quoted string at the username and
  // inject a following host. POSIX single quotes have no escape. The
  // bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%27ser:p@h/db?sslmode=require').url,
    'postgresql://u%27ser:p@h/db?sslmode=require',
  );
});

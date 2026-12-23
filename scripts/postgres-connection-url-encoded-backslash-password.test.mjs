import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded backslash in the password is not treated as an escape', () => {
  // Distinct from encoded space (%20, form-urlencoded plus), encoded +
  // (%2B), encoded % (%25), encoded : (%3A, userinfo delimiter), encoded @
  // (%40, userinfo/host), encoded , (%2C, failover host list), encoded #
  // (%23, fragment), encoded ? (%3F, query), encoded / (%2F, path), encoded
  // ; (%3B, parameter separator), encoded = (%3D, assignment), encoded &
  // (%26, query separator), encoded [ (%5B, IPv6 host opener), encoded
  // newline (%0A, line feed), encoded " (%22, quoted-string terminator),
  // encoded $ (%24, POSIX parameter), and encoded CR (%0D, line terminator).
  // p%5Css is a password containing a backslash. Decoding then interpolating
  // the URL into JSON, C, a Windows path, or a quoted shell string would
  // treat \s as an escape and drop or rewrite the following byte. The bytes
  // stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%5Css@h/db?sslmode=require').url,
    'postgresql://u:p%5Css@h/db?sslmode=require',
  );
});

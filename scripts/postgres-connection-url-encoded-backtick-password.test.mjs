import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded backtick in the password is not treated as command substitution', () => {
  // Distinct from encoded space (%20, form-urlencoded plus), encoded +
  // (%2B), encoded % (%25), encoded : (%3A, userinfo delimiter), encoded @
  // (%40, userinfo/host), encoded , (%2C, failover host list), encoded #
  // (%23, fragment), encoded ? (%3F, query), encoded / (%2F, path), encoded
  // ; (%3B, parameter separator), encoded = (%3D, assignment), encoded &
  // (%26, query separator), encoded [ (%5B, IPv6 host opener), encoded
  // newline (%0A, line feed), encoded " (%22, quoted-string terminator),
  // encoded $ (%24, POSIX parameter), encoded CR (%0D, line terminator),
  // and encoded backslash (%5C, escape). p%60ss is a password containing a
  // backtick. Decoding then interpolating the URL into a POSIX shell would
  // run command substitution on `ss` and replace the password. The bytes
  // stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%60ss@h/db?sslmode=require').url,
    'postgresql://u:p%60ss@h/db?sslmode=require',
  );
});

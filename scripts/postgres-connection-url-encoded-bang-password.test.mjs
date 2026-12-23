import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded bang in the password is not treated as history expansion', () => {
  // Distinct from encoded space (%20, form-urlencoded plus), encoded +
  // (%2B), encoded % (%25), encoded : (%3A, userinfo delimiter), encoded @
  // (%40, userinfo/host), encoded , (%2C, failover host list), encoded #
  // (%23, fragment), encoded ? (%3F, query), encoded / (%2F, path), encoded
  // ; (%3B, parameter separator), encoded = (%3D, assignment), encoded &
  // (%26, query separator), encoded [ (%5B, IPv6 host opener), encoded
  // newline (%0A, line feed), encoded " (%22, quoted-string terminator),
  // encoded $ (%24, POSIX parameter), encoded CR (%0D, line terminator),
  // encoded backslash (%5C, escape), and encoded backtick (%60, command
  // substitution). p%21ss is a password containing !. Decoding then
  // interpolating the URL into an interactive bash would expand !ss from
  // history even inside double quotes and replace the password. The bytes
  // stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%21ss@h/db?sslmode=require').url,
    'postgresql://u:p%21ss@h/db?sslmode=require',
  );
});

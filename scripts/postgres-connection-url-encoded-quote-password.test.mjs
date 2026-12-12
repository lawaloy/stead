import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded double quote in the password is not treated as a quoted-string terminator', () => {
  // Distinct from encoded space (%20, form-urlencoded plus), encoded +
  // (%2B), encoded % (%25), encoded : (%3A, userinfo delimiter), encoded @
  // (%40, userinfo/host), encoded , (%2C, failover host list), encoded #
  // (%23, fragment), encoded ? (%3F, query), encoded / (%2F, path), encoded
  // ; (%3B, parameter separator), encoded = (%3D, assignment), encoded &
  // (%26, query separator), encoded [ (%5B, IPv6 host opener), and encoded
  // newline (%0A, line break). p%22ss is a password containing ". Decoding
  // then wrapping the URL in double quotes would terminate the quoted
  // string at the password and inject a following host. The bytes stay
  // encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%22ss@h/db?sslmode=require').url,
    'postgresql://u:p%22ss@h/db?sslmode=require',
  );
});

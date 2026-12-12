import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded dollar sign in the password is not treated as a shell variable', () => {
  // Distinct from encoded space (%20, form-urlencoded plus), encoded +
  // (%2B), encoded % (%25), encoded : (%3A, userinfo delimiter), encoded @
  // (%40, userinfo/host), encoded , (%2C, failover host list), encoded #
  // (%23, fragment), encoded ? (%3F, query), encoded / (%2F, path), encoded
  // ; (%3B, parameter separator), encoded = (%3D, assignment), encoded &
  // (%26, query separator), encoded [ (%5B, IPv6 host opener), encoded
  // newline (%0A, line break), and encoded " (%22, quoted-string terminator).
  // p%24ss is a password containing $. Decoding then interpolating the URL
  // in a POSIX shell would expand $ss and inject a following host. The bytes
  // stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%24ss@h/db?sslmode=require').url,
    'postgresql://u:p%24ss@h/db?sslmode=require',
  );
});

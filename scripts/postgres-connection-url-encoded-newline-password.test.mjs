import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded newline in the password is not treated as a line break', () => {
  // Distinct from encoded space (%20, form-urlencoded plus), encoded +
  // (%2B), encoded % (%25), encoded : (%3A, userinfo delimiter), encoded @
  // (%40, userinfo/host), encoded , (%2C, failover host list), encoded #
  // (%23, fragment), encoded ? (%3F, query), encoded / (%2F, path), encoded
  // ; (%3B, parameter separator), encoded = (%3D, assignment), encoded &
  // (%26, query separator), and encoded [ (%5B, IPv6 host opener). p%0Ass
  // is a password containing LF. Decoding then interpolating the URL into a
  // shell or HTTP header would split the line and inject a following host.
  // The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%0Ass@h/db?sslmode=require').url,
    'postgresql://u:p%0Ass@h/db?sslmode=require',
  );
});

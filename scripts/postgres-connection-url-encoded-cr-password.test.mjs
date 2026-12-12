import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded carriage return in the password is not treated as a line break', () => {
  // Distinct from encoded space (%20, form-urlencoded plus), encoded +
  // (%2B), encoded % (%25), encoded : (%3A, userinfo delimiter), encoded @
  // (%40, userinfo/host), encoded , (%2C, failover host list), encoded #
  // (%23, fragment), encoded ? (%3F, query), encoded / (%2F, path), encoded
  // ; (%3B, parameter separator), encoded = (%3D, assignment), encoded &
  // (%26, query separator), encoded [ (%5B, IPv6 host opener), encoded
  // newline (%0A, line feed), encoded " (%22, quoted-string terminator),
  // and encoded $ (%24, POSIX parameter). p%0Dss is a password containing
  // CR. Decoding then interpolating the URL into a shell, .env, or HTTP
  // header would split the line at CR and inject a following host. The
  // bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%0Dss@h/db?sslmode=require').url,
    'postgresql://u:p%0Dss@h/db?sslmode=require',
  );
});

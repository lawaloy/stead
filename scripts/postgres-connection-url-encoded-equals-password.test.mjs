import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded = in the password is not treated as a parameter assignment', () => {
  // Distinct from encoded & (%26, query separator), encoded ; (%3B,
  // parameter separator), encoded : (%3A, userinfo delimiter), encoded +
  // (%2B), encoded space (%20), encoded % (%25), encoded / (%2F), encoded ?
  // (%3F), encoded # (%23), and encoded @ (%40, userinfo/host). p%3Dss is a
  // password containing =. Decoding then splitting on = would cut the
  // password and inject a query assignment before libpq sees it. The bytes
  // stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%3Dss@h/db?sslmode=require').url,
    'postgresql://u:p%3Dss@h/db?sslmode=require',
  );
});

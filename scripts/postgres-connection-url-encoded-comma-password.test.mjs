import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded comma in the password is not treated as a host-list separator', () => {
  // Distinct from encoded & (%26, query separator), encoded ; (%3B,
  // parameter separator), encoded = (%3D, assignment), encoded : (%3A,
  // userinfo delimiter), encoded + (%2B), encoded space (%20), encoded %
  // (%25), encoded / (%2F), encoded ? (%3F), encoded # (%23), and encoded @
  // (%40, userinfo/host). p%2Css is a password containing a comma. libpq
  // connection URIs use commas between failover hosts. Decoding then
  // splitting on comma would cut the password into a second host before
  // libpq sees it. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%2Css@h/db?sslmode=require').url,
    'postgresql://u:p%2Css@h/db?sslmode=require',
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded : in the password is not treated as the userinfo delimiter', () => {
  // Distinct from encoded @ (%40, userinfo/host), encoded ? (%3F, query),
  // encoded / (%2F, path), and encoded # (%23, fragment). p%3Ass is a
  // password containing :. Decoding before splitting on : would take the
  // password as host and drop sslmode.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%3Ass@h/db?sslmode=require').url,
    'postgresql://u:p%3Ass@h/db?sslmode=require',
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded % in the password is not double-decoded', () => {
  // Distinct from encoded + (%2B, form-urlencoded space), encoded :
  // (%3A, userinfo delimiter), encoded / (%2F, path), encoded ? (%3F,
  // query), encoded # (%23, fragment), and encoded @ (%40, userinfo/host).
  // p%25ss is a password containing %. decodeURIComponent twice would turn
  // %2540 into @ and inject a userinfo delimiter before libpq sees it. The
  // bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%25ss@h/db?sslmode=require').url,
    'postgresql://u:p%25ss@h/db?sslmode=require',
  );
});

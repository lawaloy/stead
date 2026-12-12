import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded @ in the password is not treated as the userinfo/host delimiter', () => {
  // Distinct from encoded : (%3A, userinfo user/password), encoded ? (%3F,
  // query), encoded / (%2F, path), encoded # (%23, fragment), and encoded
  // & (%26, query separator). p%40ss is a password containing @. Decoding
  // the whole URL before splitting on @ would take `ss@h/db?sslmode=require`
  // as the host and drop sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%40ss@h/db?sslmode=require').url,
    'postgresql://u:p%40ss@h/db?sslmode=require',
  );
});

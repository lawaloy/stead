import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded @ in the username is not treated as the userinfo/host delimiter', () => {
  // Distinct from encoded @ in the password (p%40ss), encoded : (%3A,
  // userinfo user/password), encoded ? (%3F, query), encoded / (%2F, path),
  // and encoded # (%23, fragment). u%40ser is a username containing @.
  // Decoding the whole URL before splitting on the first @ would take
  // `ser:p@h/db?sslmode=require` as the host and drop sslmode. The bytes
  // stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%40ser:p@h/db?sslmode=require').url,
    'postgresql://u%40ser:p@h/db?sslmode=require',
  );
});

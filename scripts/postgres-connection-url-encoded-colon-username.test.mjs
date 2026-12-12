import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded : in the username is not treated as the userinfo delimiter', () => {
  // Distinct from encoded : in the password (p%3Ass), encoded @ (%40,
  // userinfo/host), encoded ? (%3F, query), encoded / (%2F, path), and
  // encoded # (%23, fragment). u%3Aser is a username containing :.
  // Decoding the whole URL before splitting on the first : after the scheme
  // would take `u` as the user and `ser:p` as the password. The bytes stay
  // encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%3Aser:p@h/db?sslmode=require').url,
    'postgresql://u%3Aser:p@h/db?sslmode=require',
  );
});

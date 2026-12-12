import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded / in the username is not treated as the path delimiter', () => {
  // Distinct from encoded / in the password (p%2Fss), encoded : (%3A,
  // userinfo user/password), encoded @ (%40, userinfo/host), encoded ?
  // (%3F, query), and encoded # (%23, fragment). u%2Fser is a username
  // containing /. Decoding the whole URL before splitting on / would take
  // `u` as the host and `ser:p@h/db` as the database path, and drop
  // sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%2Fser:p@h/db?sslmode=require').url,
    'postgresql://u%2Fser:p@h/db?sslmode=require',
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded # in the username is not treated as a URL fragment', () => {
  // Distinct from encoded # in the password (p%23ss), encoded : (%3A,
  // userinfo user/password), encoded @ (%40, userinfo/host), encoded ?
  // (%3F, query), and encoded / (%2F, path). u%23ser is a username
  // containing #. includes('#') on the raw URL must not reject %23, and
  // decoding the whole URL before that check would throw or take `ser:p@h/db`
  // as a fragment and drop sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%23ser:p@h/db?sslmode=require').url,
    'postgresql://u%23ser:p@h/db?sslmode=require',
  );
});

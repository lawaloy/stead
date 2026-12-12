import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded & in the password is not treated as a query separator', () => {
  // Distinct from encoded & (%26) inside a kept libpq options value, which
  // splits the query string, and from encoded ? (%3F), encoded # (%23), and
  // encoded : (%3A) in the password. p%26ss is a password containing &.
  // Decoding the whole URL before split('&') would cut userinfo in two,
  // treat `ss@h/db?sslmode=require` as another query parameter, and drop
  // sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%26ss@h/db?sslmode=require').url,
    'postgresql://u:p%26ss@h/db?sslmode=require',
  );
});

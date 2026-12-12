import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded ? in the username is not treated as the query delimiter', () => {
  // Distinct from encoded ? in the password (p%3Fss), encoded # in the
  // username (u%23ser, fragment), encoded : (%3A, userinfo user/password),
  // encoded @ (%40, userinfo/host), encoded & (%26, query separator),
  // encoded / (%2F, path), and encoded % (%25, double-decode). u%3Fser is a
  // username containing ?. indexOf('?') on the decoded URL would split
  // inside the username, take `ser:p@h/db` as the query, and drop sslmode.
  // The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%3Fser:p@h/db?sslmode=require').url,
    'postgresql://u%3Fser:p@h/db?sslmode=require',
  );
});

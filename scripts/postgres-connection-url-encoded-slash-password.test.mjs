import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded / in the password is not treated as the path delimiter', () => {
  // Distinct from encoded ? (%3F, query) and encoded # (%23, fragment).
  // p%2Fss is a password containing /. Decoding before splitting on / would
  // treat the password as the database path and drop sslmode.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%2Fss@h/db?sslmode=require').url,
    'postgresql://u:p%2Fss@h/db?sslmode=require',
  );
});

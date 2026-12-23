import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded ? in the password is not treated as the query delimiter', () => {
  // Distinct from encoded # (%23), which is only special because includes('#')
  // refuses fragments. p%3Fss is a password containing ?. indexOf('?') on the
  // decoded URL would split inside the password and drop sslmode.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%3Fss@h/db?sslmode=require').url,
    'postgresql://u:p%3Fss@h/db?sslmode=require',
  );
});

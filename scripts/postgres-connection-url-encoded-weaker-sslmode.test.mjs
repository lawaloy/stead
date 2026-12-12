import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a percent-encoded weaker sslmode is still upgraded under sslaccept=strict', () => {
  // Distinct from an unencoded prefer/require and from encoding sslaccept.
  // Skipping decodeURIComponent would leave pre%66er out of the weaker set
  // and keep libpq's default prefer instead of verify-full.
  assert.equal(
    libpqConnectionUrl(
      'postgresql://h/db?sslmode=pre%66er&sslaccept=strict',
    ).url.split('?')[1],
    'sslmode=verify-full',
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a hyphenated sslaccept=accept-invalid-certs still upgrades a weaker sslmode', () => {
  // Distinct from ACCEPT_INVALID_CERTS / Strict case folding and from the
  // exact accept_invalid_certs token. Prisma only skips verification for that
  // exact underscore spelling. A hyphenated typo must still upgrade prefer;
  // treating hyphens as a disable would keep plaintext-capable prefer.
  assert.equal(
    libpqConnectionUrl(
      'postgresql://h/db?sslaccept=accept-invalid-certs&sslmode=prefer',
    ).url.split('?')[1],
    'sslmode=verify-full',
  );
});

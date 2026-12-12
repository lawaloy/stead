import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('sslaccept=false and sslaccept=0 still upgrade a weaker sslmode', () => {
  // Distinct from ACCEPT_INVALID_CERTS / Strict case folding, from a flag
  // with no value, and from the exact accept_invalid_certs token. Prisma
  // treats every other value as strict. A boolean-looking disable
  // (false / 0) must still upgrade prefer; a truthiness check would keep
  // plaintext-capable prefer.
  for (const value of ['false', '0']) {
    assert.equal(
      libpqConnectionUrl(
        `postgresql://h/db?sslaccept=${value}&sslmode=prefer`,
      ).url.split('?')[1],
      'sslmode=verify-full',
      value,
    );
  }
});

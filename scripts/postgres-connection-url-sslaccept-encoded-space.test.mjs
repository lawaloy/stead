import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a trailing encoded space on sslaccept=accept_invalid_certs still upgrades a weaker sslmode', () => {
  // Distinct from a trailing '+' (decodeURIComponent leaves the plus;
  // URLSearchParams would turn it into a space). '%20' decodes to a trailing
  // space, which must not match accept_invalid_certs. Trimming after decode
  // would skip verification and keep plaintext-capable prefer.
  assert.equal(
    libpqConnectionUrl(
      'postgresql://h/db?sslaccept=accept_invalid_certs%20&sslmode=prefer',
    ).url.split('?')[1],
    'sslmode=verify-full',
  );
});

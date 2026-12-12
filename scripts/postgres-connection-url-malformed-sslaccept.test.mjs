import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a malformed sslaccept encoding is treated as strict, not as accept_invalid_certs', () => {
  // Distinct from a valid encoding of accept_invalid_certs, which skips the
  // upgrade. decodeURIComponent throws on a truncated percent sequence; the
  // helper keeps the raw value, which must not disable certificate checks.
  const query = (raw) =>
    libpqConnectionUrl(`postgresql://h/db?${raw}`).url.split('?')[1];
  assert.equal(
    query('sslaccept=accept_invalid_certs%&sslmode=require'),
    'sslmode=verify-full',
  );
  assert.equal(query('sslaccept=%ZZ&sslmode=prefer'), 'sslmode=verify-full');
});

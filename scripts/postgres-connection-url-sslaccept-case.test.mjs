import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

const query = (raw) => libpqConnectionUrl(`postgresql://h/db?${raw}`).url;

test('only the exact sslaccept=accept_invalid_certs value skips certificate checks', () => {
  // Distinct from empty sslaccept, flag-style sslaccept, and last-sslaccept
  // wins. Prisma treats every other value as strict, so a mistyped disable
  // must still upgrade weaker sslmode instead of silently skipping TLS
  // verification.
  assert.equal(
    query('sslaccept=ACCEPT_INVALID_CERTS&sslmode=prefer'),
    'postgresql://h/db?sslmode=verify-full',
  );
  assert.equal(
    query('sslaccept=Strict&sslmode=require'),
    'postgresql://h/db?sslmode=verify-full',
  );
  assert.equal(
    query('sslaccept=accept_invalid_certs&sslmode=prefer'),
    'postgresql://h/db?sslmode=prefer',
  );
});

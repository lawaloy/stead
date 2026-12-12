import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

const query = (raw) => libpqConnectionUrl(`postgresql://h/db?${raw}`).url;

test('sslmode is left alone when Prisma sslaccept is omitted', () => {
  // Without sslaccept, libpq's own mode is the operator's TLS policy. Upgrading
  // prefer/require/verify-ca to verify-full would break Docker Postgres and
  // hostname-unchecked CA setups that never set Prisma's sslaccept.
  assert.equal(query('sslmode=prefer'), 'postgresql://h/db?sslmode=prefer');
  assert.equal(query('sslmode=require'), 'postgresql://h/db?sslmode=require');
  assert.equal(
    query('sslmode=verify-ca'),
    'postgresql://h/db?sslmode=verify-ca',
  );
});

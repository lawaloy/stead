import assert from 'node:assert/strict';
import test from 'node:test';
import {
  libpqConnectionUrl,
  prismaConnectionUrl,
  withDatabase,
} from './postgres-connection-url.mjs';

const tls =
  'sslmode=verify-full&sslrootcert=/etc/ssl/ca.pem&sslcert=/etc/ssl/client.crt' +
  '&sslkey=/etc/ssl/client.key&sslcrl=/etc/ssl/root.crl&sslpassword=s%40cret' +
  '&connect_timeout=5&options=-c%20statement_timeout%3D0';

test('libpq URLs keep every libpq option and drop only Prisma-only parameters', () => {
  const { url, schema } = libpqConnectionUrl(
    `postgresql://u:p%40ss@db.example:5432/stead?schema=app&${tls}` +
      '&connection_limit=5&pool_timeout=10&pgbouncer=true&socket_timeout=3' +
      '&statement_cache_size=0&sslidentity=id.p12&sslaccept=accept_invalid_certs' +
      '&max_connection_lifetime=0&max_idle_connection_lifetime=300',
  );
  assert.equal(schema, 'app');
  // Byte for byte: %20 must not become "+", which libpq does not decode.
  assert.equal(url, `postgresql://u:p%40ss@db.example:5432/stead?${tls}`);
});

test('a URL with only ?schema= becomes a bare libpq URL', () => {
  assert.deepEqual(
    libpqConnectionUrl(
      'postgresql://stead:stead@localhost:5432/stead?schema=e2e',
    ),
    { url: 'postgresql://stead:stead@localhost:5432/stead', schema: 'e2e' },
  );
  assert.equal(
    libpqConnectionUrl('postgresql://localhost/stead').schema,
    'public',
  );
});

test('sslaccept=strict maps to verify-full and never weakens an explicit mode', () => {
  const strict = (query) =>
    libpqConnectionUrl(`postgresql://h/db?${query}`).url.split('?')[1];
  assert.equal(strict('sslaccept=strict'), 'sslmode=verify-full');
  assert.equal(
    strict('sslmode=require&sslaccept=strict'),
    'sslmode=verify-full',
  );
  assert.equal(
    strict('sslaccept=strict&sslmode=verify-ca'),
    'sslmode=verify-full',
  );
  assert.equal(
    strict('sslmode=verify-full&sslaccept=strict'),
    'sslmode=verify-full',
  );
  assert.equal(strict('sslmode=disable&sslaccept=strict'), 'sslmode=disable');
  assert.equal(
    strict('sslmode=require&sslaccept=accept_invalid_certs'),
    'sslmode=require',
  );
});

test('scratch database URLs change only the database name', () => {
  const { url } = libpqConnectionUrl(
    `postgresql://u:p%40ss@[::1]:5432/stead?schema=app&${tls}`,
  );
  assert.equal(
    withDatabase(url, 'stead_restore_drill_1'),
    `postgresql://u:p%40ss@[::1]:5432/stead_restore_drill_1?${tls}`,
  );
  assert.equal(
    withDatabase('postgresql://localhost', 'postgres'),
    'postgresql://localhost/postgres',
  );
});

test('Prisma URLs for scratch databases keep the original parameters', () => {
  const source =
    'postgresql://h/stead?sslaccept=strict&sslmode=require&schema=app';
  assert.equal(
    prismaConnectionUrl(source, 'scratch', 'app'),
    'postgresql://h/scratch?sslaccept=strict&sslmode=require&schema=app',
  );
  assert.equal(
    prismaConnectionUrl(
      'postgresql://h/stead?sslmode=disable',
      'scratch',
      'public',
    ),
    'postgresql://h/scratch?sslmode=disable&schema=public',
  );
});

test('fragments are refused rather than misparsed', () => {
  assert.throws(
    () => libpqConnectionUrl('postgresql://h/db?schema=a#b'),
    /must not contain "#"/,
  );
});

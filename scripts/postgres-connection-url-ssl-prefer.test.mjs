import assert from 'node:assert/strict';
import test from 'node:test';
import {
  libpqConnectionUrl,
  prismaConnectionUrl,
} from './postgres-connection-url.mjs';

const query = (raw) => libpqConnectionUrl(`postgresql://h/db?${raw}`);

test('sslaccept=strict upgrades libpq default modes prefer and allow to verify-full', () => {
  assert.equal(
    query('sslmode=prefer&sslaccept=strict').url.split('?')[1],
    'sslmode=verify-full',
  );
  assert.equal(
    query('sslmode=allow&sslaccept=strict').url.split('?')[1],
    'sslmode=verify-full',
  );
  // Prisma treats any sslaccept other than accept_invalid_certs as strict,
  // including an empty value.
  assert.equal(query('sslaccept=').url.split('?')[1], 'sslmode=verify-full');
});

test('an empty schema= parameter is public for libpq and kept empty for Prisma', () => {
  assert.deepEqual(
    libpqConnectionUrl(
      'postgresql://stead:stead@localhost:5432/stead?schema=&sslmode=require',
    ),
    {
      url: 'postgresql://stead:stead@localhost:5432/stead?sslmode=require',
      schema: 'public',
    },
  );
  // prismaConnectionUrl does not replace a present schema parameter, even
  // when it is empty and libpqConnectionUrl treated it as public.
  assert.equal(
    prismaConnectionUrl(
      'postgresql://h/stead?schema=&sslmode=require',
      'scratch',
      'public',
    ),
    'postgresql://h/scratch?schema=&sslmode=require',
  );
});

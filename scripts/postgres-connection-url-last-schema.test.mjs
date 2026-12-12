import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('the last schema parameter is the Prisma schema used for libpq tools', () => {
  assert.deepEqual(
    libpqConnectionUrl(
      'postgresql://h/stead?schema=public&sslmode=require&schema=app',
    ),
    {
      url: 'postgresql://h/stead?sslmode=require',
      schema: 'app',
    },
  );
});

test('a percent-encoded schema value is decoded before it is used', () => {
  assert.equal(
    libpqConnectionUrl('postgresql://h/stead?schema=app%5fprod&sslmode=require')
      .schema,
    'app_prod',
  );
});

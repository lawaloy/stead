import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('percent-encoded Prisma-only parameter names are still stripped', () => {
  const { url, schema } = libpqConnectionUrl(
    'postgresql://h/db?%73chema=app&sslmode=require&%63onnection_limit=5',
  );
  assert.equal(schema, 'app');
  assert.equal(url, 'postgresql://h/db?sslmode=require');
});

test('a percent-encoded sslaccept=strict still upgrades a weaker sslmode', () => {
  assert.equal(
    libpqConnectionUrl(
      'postgresql://h/db?%73slaccept=strict&sslmode=prefer',
    ).url.split('?')[1],
    'sslmode=verify-full',
  );
});

test('sslaccept as a flag, with no value, is treated as strict', () => {
  assert.equal(
    libpqConnectionUrl('postgresql://h/db?sslaccept&sslmode=prefer').url.split(
      '?',
    )[1],
    'sslmode=verify-full',
  );
});

test('a malformed percent-encoded schema is kept without throwing', () => {
  assert.deepEqual(
    libpqConnectionUrl('postgresql://h/db?schema=%E0%A4%A&sslmode=require'),
    {
      url: 'postgresql://h/db?sslmode=require',
      schema: '%E0%A4%A',
    },
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  libpqConnectionUrl,
  prismaConnectionUrl,
} from './postgres-connection-url.mjs';

test('a trailing ? is treated as no query, not as a blank parameter', () => {
  // query === '' must not go through split('&'), which would keep a nameless
  // parameter and leave libpq with a trailing ? or ?&.
  assert.deepEqual(libpqConnectionUrl('postgresql://h/db?'), {
    url: 'postgresql://h/db',
    schema: 'public',
  });
  assert.equal(
    prismaConnectionUrl('postgresql://h/stead?', 'scratch', 'public'),
    'postgresql://h/scratch?schema=public',
  );
});

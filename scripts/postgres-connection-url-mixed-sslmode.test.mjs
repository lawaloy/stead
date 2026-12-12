import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

const query = (raw) => libpqConnectionUrl(`postgresql://h/db?${raw}`).url;

test('mixed sslmode values are left alone when one is not weaker than verify-full', () => {
  // disable is not in the weaker set, so every() is false and prefer is not
  // rewritten either. libpq keeps both parameters as written.
  assert.equal(
    query('sslmode=disable&sslmode=prefer&sslaccept=strict'),
    'postgresql://h/db?sslmode=disable&sslmode=prefer',
  );
});

test('the last sslaccept decides whether a weaker sslmode is upgraded', () => {
  assert.equal(
    query('sslaccept=strict&sslmode=prefer&sslaccept=accept_invalid_certs'),
    'postgresql://h/db?sslmode=prefer',
  );
  assert.equal(
    query('sslaccept=accept_invalid_certs&sslmode=prefer&sslaccept=strict'),
    'postgresql://h/db?sslmode=verify-full',
  );
});

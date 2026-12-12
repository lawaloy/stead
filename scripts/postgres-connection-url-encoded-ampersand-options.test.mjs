import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded & in a kept libpq option is not treated as a query separator', () => {
  // Distinct from encoded space (%20) and encoded equals (%3D) in options,
  // which the main suite already keeps byte for byte. %26 is the raw query
  // separator. Decoding before split('&') would cut options in two, inject
  // port=5432, and drop the rest of the libpq session options.
  assert.equal(
    libpqConnectionUrl(
      'postgresql://h/db?sslmode=require&options=-c%20search_path%3Dapp%26port%3D5432',
    ).url,
    'postgresql://h/db?sslmode=require&options=-c%20search_path%3Dapp%26port%3D5432',
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a plus-suffixed sslaccept=accept_invalid_certs still upgrades a weaker sslmode', () => {
  // Distinct from the hyphenated token, case folding, and a percent-encoded
  // underscore. URLSearchParams treats '+' as space, so a later trim could
  // match accept_invalid_certs and skip verification. decodeURIComponent
  // leaves the plus, which must stay strict and still upgrade prefer.
  assert.equal(
    libpqConnectionUrl(
      'postgresql://h/db?sslaccept=accept_invalid_certs+&sslmode=prefer',
    ).url.split('?')[1],
    'sslmode=verify-full',
  );
});

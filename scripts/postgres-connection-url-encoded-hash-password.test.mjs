import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded # in the password is not treated as a URL fragment', () => {
  // Distinct from a raw # fragment, which is refused so the query string
  // cannot be stripped. p%23ss is a password containing #; includes('#')
  // must not reject it, and the bytes stay encoded so libpq still sees '#'.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%23ss@h/db?sslmode=require').url,
    'postgresql://u:p%23ss@h/db?sslmode=require',
  );
});

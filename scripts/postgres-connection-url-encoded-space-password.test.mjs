import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded space in the password is not turned into a plus', () => {
  // Distinct from encoded + (%2B, a literal plus), encoded ; (%3B, parameter
  // separator), encoded % (%25, percent), encoded : (%3A, userinfo delimiter),
  // encoded / (%2F, path), encoded ? (%3F, query), encoded # (%23, fragment),
  // and encoded @ (%40, userinfo/host). p%20ss is a password containing a
  // space. URLSearchParams re-serialization turns %20 into +, and libpq does
  // not decode + as space, so the password would change before libpq sees it.
  // The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%20ss@h/db?sslmode=require').url,
    'postgresql://u:p%20ss@h/db?sslmode=require',
  );
});

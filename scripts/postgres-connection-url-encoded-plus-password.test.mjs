import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded + in the password is not treated as a form-urlencoded space', () => {
  // Distinct from encoded : (%3A, userinfo delimiter), encoded / (%2F, path),
  // encoded ? (%3F, query), encoded # (%23, fragment), and encoded @ (%40,
  // userinfo/host). p%2Bss is a password containing +. Form-urlencoded
  // decoding treats + as space and would change the password before libpq
  // sees it. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%2Bss@h/db?sslmode=require').url,
    'postgresql://u:p%2Bss@h/db?sslmode=require',
  );
});

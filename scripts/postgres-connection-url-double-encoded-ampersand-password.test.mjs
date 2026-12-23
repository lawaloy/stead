import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded & in the password is not decoded into a query separator', () => {
  // Distinct from encoded & in the password (p%26ss, a single-encoded
  // query separator that includes('&') must not reject in userinfo),
  // from encoded & inside a kept libpq options value, from
  // double-encoded # (p%2523ss), from double-encoded ? (p%253Fss), from
  // double-encoded / (p%252Fss), from double-encoded : (p%253Ass), and
  // from double-encoded @ (p%2540ss). p%2526ss is a password containing
  // the three characters %, 2, and 6 — one decodeURIComponent turn
  // yields %26, not &. Decoding twice would inject & before split('&'),
  // cutting userinfo in two and dropping sslmode. An ampersand-only
  // sanitizer that locked p%26ss, or a hash/question/slash/colon/at-only
  // double-decode check, would still miss this sequence. The bytes stay
  // encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%2526ss@h/db?sslmode=require').url,
    'postgresql://u:p%2526ss@h/db?sslmode=require',
  );
});

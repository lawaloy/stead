import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded # in the password is not decoded into a URL fragment', () => {
  // Distinct from encoded # in the password (p%23ss, a single-encoded
  // fragment delimiter that includes('#') must not reject), from a raw
  // # fragment (refused so the query cannot be stripped), from
  // double-encoded / (p%252Fss), from double-encoded : (p%253Ass), from
  // double-encoded @ (p%2540ss), and from double-encoded ? (p%253Fss).
  // p%2523ss is a password containing the three characters %, 2, and 3
  // — one decodeURIComponent turn yields %23, not #. Decoding twice
  // would inject # before the fragment check, throwing and dropping
  // sslmode. A hash-only sanitizer that locked p%23ss, or a
  // slash/colon/at/question-only double-decode check, would still miss
  // this sequence. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%2523ss@h/db?sslmode=require').url,
    'postgresql://u:p%2523ss@h/db?sslmode=require',
  );
});

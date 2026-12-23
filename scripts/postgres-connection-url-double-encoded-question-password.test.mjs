import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded ? in the password is not decoded into the query delimiter', () => {
  // Distinct from encoded ? in the username (u%3Fser, a single-encoded
  // query delimiter), from encoded ? in the password (p%3Fss), from
  // double-encoded / (p%252Fss, the path delimiter after two
  // decodeURIComponent turns), from double-encoded : (p%253Ass), and
  // from double-encoded @ (p%2540ss). p%253Fss is a password containing
  // the three characters %, 3, and F — one decodeURIComponent turn
  // yields %3F, not ?. Decoding twice would inject ? before the query
  // split, taking `ss@h/db` as the query and dropping sslmode. A
  // question-only sanitizer that locked u%3Fser or p%3Fss, or a
  // slash/colon/at-only double-decode check, would still miss this
  // sequence. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%253Fss@h/db?sslmode=require').url,
    'postgresql://u:p%253Fss@h/db?sslmode=require',
  );
});

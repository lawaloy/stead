import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded / in the password is not decoded into the path delimiter', () => {
  // Distinct from encoded / in the password (p%2Fss, a single-encoded
  // path delimiter), from double-encoded : (p%253Ass, the userinfo
  // delimiter after two decodeURIComponent turns), from double-encoded
  // @ (p%2540ss), and from encoded % in the password (p%25ss).
  // p%252Fss is a password containing the three characters %, 2, and
  // F — one decodeURIComponent turn yields %2F, not /. Decoding twice
  // would inject / before the path split, taking `ss@h` as the
  // database name and dropping sslmode. A slash-only sanitizer that
  // locked p%2Fss, or a colon/at-only double-decode check, would still
  // miss this sequence. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%252Fss@h/db?sslmode=require').url,
    'postgresql://u:p%252Fss@h/db?sslmode=require',
  );
});

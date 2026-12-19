import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded space in the password is not decoded into a userinfo separator', () => {
  // Distinct from encoded space in the password (p%20ss, a single-encoded
  // space that decodeURIComponent must not run twice and that URL
  // userinfo splitting must not treat as a delimiter), from
  // double-encoded comma (p%252Css), from double-encoded = (p%253Dss),
  // from double-encoded + (p%252Bss), from double-encoded % (p%2525ss),
  // from double-encoded ; (p%253Bss), from double-encoded & (p%2526ss),
  // from double-encoded # (p%2523ss), from double-encoded ? (p%253Fss),
  // from double-encoded / (p%252Fss), from double-encoded : (p%253Ass),
  // and from double-encoded @ (p%2540ss). p%2520ss is a password
  // containing the three characters %, 2, and 0 — one
  // decodeURIComponent turn yields %20, not a space. Decoding until no
  // % remains would inject a bare space into userinfo; splitting on
  // unencoded whitespace would cut the password before libpq sees it.
  // A space-only sanitizer that locked p%20ss, or a delimiter-only
  // double-decode check, would still miss this sequence. The bytes stay
  // encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%2520ss@h/db?sslmode=require').url,
    'postgresql://u:p%2520ss@h/db?sslmode=require',
  );
});

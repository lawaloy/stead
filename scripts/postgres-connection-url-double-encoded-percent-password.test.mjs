import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded % in the password is not decoded into a new percent-escape', () => {
  // Distinct from encoded % in the password (p%25ss, a single-encoded
  // percent that decodeURIComponent must not run twice), from
  // double-encoded ; (p%253Bss), from double-encoded & (p%2526ss), from
  // double-encoded # (p%2523ss), from double-encoded ? (p%253Fss), from
  // double-encoded / (p%252Fss), from double-encoded : (p%253Ass), and
  // from double-encoded @ (p%2540ss). p%2525ss is a password containing
  // the three characters %, 2, and 5 — one decodeURIComponent turn
  // yields %25, not %. Decoding until no % remains would inject a bare
  // percent into userinfo and then treat the following bytes as a new
  // escape, cutting sslmode or the host. A percent-only sanitizer that
  // locked p%25ss, or a delimiter-only double-decode check, would still
  // miss this sequence. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%2525ss@h/db?sslmode=require').url,
    'postgresql://u:p%2525ss@h/db?sslmode=require',
  );
});

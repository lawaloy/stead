import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded comma in the password is not decoded into a host-list separator', () => {
  // Distinct from encoded comma in the password (p%2Css, a single-encoded
  // comma that decodeURIComponent must not run twice and that libpq
  // failover host-list splitting must not treat as a second host), from
  // double-encoded = (p%253Dss), from double-encoded + (p%252Bss), from
  // double-encoded % (p%2525ss), from double-encoded ; (p%253Bss), from
  // double-encoded & (p%2526ss), from double-encoded # (p%2523ss), from
  // double-encoded ? (p%253Fss), from double-encoded / (p%252Fss), from
  // double-encoded : (p%253Ass), and from double-encoded @ (p%2540ss).
  // p%252Css is a password containing the three characters %, 2, and C
  // — one decodeURIComponent turn yields %2C, not a comma. Decoding
  // until no % remains would inject a bare comma into userinfo; splitting
  // on comma would cut the password into a second host before libpq sees
  // it. A comma-only sanitizer that locked p%2Css, or a delimiter-only
  // double-decode check, would still miss this sequence. The bytes stay
  // encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%252Css@h/db?sslmode=require').url,
    'postgresql://u:p%252Css@h/db?sslmode=require',
  );
});

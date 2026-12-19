import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded = in the password is not decoded into a parameter assignment', () => {
  // Distinct from encoded = in the password (p%3Dss, a single-encoded
  // equals that decodeURIComponent must not run twice and that
  // query-string splitting must not treat as a name=value cut), from
  // double-encoded + (p%252Bss), from double-encoded % (p%2525ss), from
  // double-encoded ; (p%253Bss), from double-encoded & (p%2526ss), from
  // double-encoded # (p%2523ss), from double-encoded ? (p%253Fss), from
  // double-encoded / (p%252Fss), from double-encoded : (p%253Ass), and
  // from double-encoded @ (p%2540ss). p%253Dss is a password containing
  // the three characters %, 3, and D — one decodeURIComponent turn
  // yields %3D, not =. Decoding until no % remains would inject a bare
  // equals into userinfo; splitting on = would cut the password and
  // inject a query assignment before libpq sees it. An equals-only
  // sanitizer that locked p%3Dss, or a delimiter-only double-decode
  // check, would still miss this sequence. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%253Dss@h/db?sslmode=require').url,
    'postgresql://u:p%253Dss@h/db?sslmode=require',
  );
});

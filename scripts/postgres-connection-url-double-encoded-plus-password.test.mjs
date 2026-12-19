import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded + in the password is not decoded into a form-urlencoded space', () => {
  // Distinct from encoded + in the password (p%2Bss, a single-encoded
  // plus that decodeURIComponent must not run twice and that
  // form-urlencoded decoding must not treat as space), from
  // double-encoded % (p%2525ss), from double-encoded ; (p%253Bss), from
  // double-encoded & (p%2526ss), from double-encoded # (p%2523ss), from
  // double-encoded ? (p%253Fss), from double-encoded / (p%252Fss), from
  // double-encoded : (p%253Ass), and from double-encoded @ (p%2540ss).
  // p%252Bss is a password containing the three characters %, 2, and B —
  // one decodeURIComponent turn yields %2B, not +. Decoding until no %
  // remains would inject a bare plus into userinfo; form-urlencoded
  // then treats + as space and changes the password before libpq sees
  // it. A plus-only sanitizer that locked p%2Bss, or a delimiter-only
  // double-decode check, would still miss this sequence. The bytes stay
  // encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%252Bss@h/db?sslmode=require').url,
    'postgresql://u:p%252Bss@h/db?sslmode=require',
  );
});

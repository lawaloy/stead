import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded bang in the password is not decoded into history expansion', () => {
  // Distinct from encoded ! in the password (p%21ss, a single-encoded
  // bang that decodeURIComponent must not run twice and that interactive
  // bash must not treat as !ss history), from double-encoded $
  // (p%2524ss), from double-encoded * (p%252Ass), from double-encoded
  // space (p%2520ss), from double-encoded comma (p%252Css), from
  // double-encoded = (p%253Dss), from double-encoded + (p%252Bss), from
  // double-encoded % (p%2525ss), from double-encoded ; (p%253Bss), from
  // double-encoded & (p%2526ss), from double-encoded # (p%2523ss), from
  // double-encoded ? (p%253Fss), from double-encoded / (p%252Fss), from
  // double-encoded : (p%253Ass), and from double-encoded @ (p%2540ss).
  // p%2521ss is a password containing the three characters %, 2, and 1
  // — one decodeURIComponent turn yields %21, not !. Decoding until no
  // % remains would inject a history event into userinfo; expanding
  // !ss (even inside double quotes in interactive bash) would cut
  // `postgresql://u:p` from `ss@h/db?sslmode=require` and drop sslmode.
  // A bang-only sanitizer that locked p%21ss, or a delimiter-only
  // double-decode check, would still miss this sequence. The bytes stay
  // encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%2521ss@h/db?sslmode=require').url,
    'postgresql://u:p%2521ss@h/db?sslmode=require',
  );
});

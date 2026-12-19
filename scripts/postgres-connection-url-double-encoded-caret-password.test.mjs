import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded caret in the password is not decoded into history substitution', () => {
  // Distinct from encoded ^ in the password (p%5Ess, a single-encoded
  // caret that decodeURIComponent must not run twice and that
  // interactive bash must not treat as ^ss history substitution), from
  // double-encoded ! (p%2521ss), from double-encoded $ (p%2524ss), from
  // double-encoded * (p%252Ass), from double-encoded space (p%2520ss),
  // from double-encoded comma (p%252Css), from double-encoded =
  // (p%253Dss), from double-encoded + (p%252Bss), from double-encoded %
  // (p%2525ss), from double-encoded ; (p%253Bss), from double-encoded &
  // (p%2526ss), from double-encoded # (p%2523ss), from double-encoded ?
  // (p%253Fss), from double-encoded / (p%252Fss), from double-encoded :
  // (p%253Ass), and from double-encoded @ (p%2540ss). p%255Ess is a
  // password containing the three characters %, 5, and E — one
  // decodeURIComponent turn yields %5E, not ^. Decoding until no %
  // remains would inject a caret into userinfo; expanding ^ss (bash
  // quick substitution) would cut `postgresql://u:p` from
  // `ss@h/db?sslmode=require` and drop sslmode. A caret-only sanitizer
  // that locked p%5Ess, or a delimiter-only double-decode check, would
  // still miss this sequence. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%255Ess@h/db?sslmode=require').url,
    'postgresql://u:p%255Ess@h/db?sslmode=require',
  );
});

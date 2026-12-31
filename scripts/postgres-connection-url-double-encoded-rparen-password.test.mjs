import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded right parenthesis in the password is not decoded into a grouping closer', () => {
  // Distinct from encoded ) in the password (p%29ss, a single-encoded
  // right parenthesis that decodeURIComponent must not run twice and
  // that POSIX / regex grouping sanitizers must not treat as a
  // closer), from encoded ) in the username (u%29ser), from encoded (
  // in the password (p%28ss, opener), from double-encoded left
  // parenthesis (p%2528ss), from double-encoded ' (p%2527ss), from
  // double-encoded " (p%2522ss), from double-encoded ` (p%2560ss),
  // from double-encoded ~ (p%257Ess), from double-encoded ^ (p%255Ess),
  // from double-encoded ! (p%2521ss), from double-encoded $ (p%2524ss),
  // from double-encoded * (p%252Ass), from double-encoded space
  // (p%2520ss), from double-encoded comma (p%252Css), from
  // double-encoded = (p%253Dss), from double-encoded + (p%252Bss),
  // from double-encoded % (p%2525ss), from double-encoded ; (p%253Bss),
  // from double-encoded & (p%2526ss), from double-encoded # (p%2523ss),
  // from double-encoded ? (p%253Fss), from double-encoded / (p%252Fss),
  // from double-encoded : (p%253Ass), and from double-encoded @
  // (p%2540ss). p%2529ss is a password containing the three characters
  // %, 2, and 9 after one decodeURIComponent turn — that yields %29,
  // not ). Decoding until no % remains would inject a grouping closer
  // into userinfo; scanning for the first ) or interpolating into a
  // POSIX subshell that had already opened a `(` would cut
  // `postgresql://u:p` from `ss@h/db?sslmode=require` and drop
  // sslmode. A closer-only sanitizer that locked p%29ss, or a
  // delimiter-only double-decode check, would still miss this
  // sequence. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%2529ss@h/db?sslmode=require').url,
    'postgresql://u:p%2529ss@h/db?sslmode=require',
  );
});

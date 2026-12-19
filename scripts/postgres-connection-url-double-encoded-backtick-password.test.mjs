import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded backtick in the password is not decoded into command substitution', () => {
  // Distinct from encoded ` in the password (p%60ss, a single-encoded
  // backtick that decodeURIComponent must not run twice and that POSIX
  // shells must not treat as `ss` command substitution), from
  // double-encoded ~ (p%257Ess), from double-encoded ^ (p%255Ess), from
  // double-encoded ! (p%2521ss), from double-encoded $ (p%2524ss), from
  // double-encoded * (p%252Ass), from double-encoded space (p%2520ss),
  // from double-encoded comma (p%252Css), from double-encoded =
  // (p%253Dss), from double-encoded + (p%252Bss), from double-encoded %
  // (p%2525ss), from double-encoded ; (p%253Bss), from double-encoded &
  // (p%2526ss), from double-encoded # (p%2523ss), from double-encoded ?
  // (p%253Fss), from double-encoded / (p%252Fss), from double-encoded :
  // (p%253Ass), and from double-encoded @ (p%2540ss). p%2560ss is a
  // password containing the three characters %, 6, and 0 after one
  // decodeURIComponent turn — that yields %60, not `. Decoding until
  // no % remains would inject a backtick into userinfo; interpolating
  // the URL into a POSIX shell would run command substitution on `ss`
  // and replace the password. A backtick-only sanitizer that locked
  // p%60ss, or a delimiter-only double-decode check, would still miss
  // this sequence. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%2560ss@h/db?sslmode=require').url,
    'postgresql://u:p%2560ss@h/db?sslmode=require',
  );
});

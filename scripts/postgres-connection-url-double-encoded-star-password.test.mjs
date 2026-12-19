import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded * in the password is not decoded into a glob wildcard', () => {
  // Distinct from encoded * in the password (p%2Ass, a single-encoded
  // star that decodeURIComponent must not run twice and that glob /
  // RFC 6570 explode sanitizers must not treat as "match any"), from
  // double-encoded space (p%2520ss), from double-encoded comma
  // (p%252Css), from double-encoded = (p%253Dss), from double-encoded +
  // (p%252Bss), from double-encoded % (p%2525ss), from double-encoded ;
  // (p%253Bss), from double-encoded & (p%2526ss), from double-encoded #
  // (p%2523ss), from double-encoded ? (p%253Fss), from double-encoded /
  // (p%252Fss), from double-encoded : (p%253Ass), and from
  // double-encoded @ (p%2540ss). p%252Ass is a password containing the
  // three characters %, 2, and A — one decodeURIComponent turn yields
  // %2A, not *. Decoding until no % remains would inject a glob
  // wildcard into userinfo; expanding * (or interpolating into a POSIX
  // glob) would cut `postgresql://u:p` from `ss@h/db?sslmode=require`
  // and drop sslmode. A star-only sanitizer that locked p%2Ass, or a
  // delimiter-only double-decode check, would still miss this sequence.
  // The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%252Ass@h/db?sslmode=require').url,
    'postgresql://u:p%252Ass@h/db?sslmode=require',
  );
});

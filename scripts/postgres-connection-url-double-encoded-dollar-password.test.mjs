import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded $ in the password is not decoded into a shell variable', () => {
  // Distinct from encoded $ in the password (p%24ss, a single-encoded
  // dollar that decodeURIComponent must not run twice and that POSIX
  // shells must not treat as $ss), from double-encoded * (p%252Ass),
  // from double-encoded space (p%2520ss), from double-encoded comma
  // (p%252Css), from double-encoded = (p%253Dss), from double-encoded +
  // (p%252Bss), from double-encoded % (p%2525ss), from double-encoded ;
  // (p%253Bss), from double-encoded & (p%2526ss), from double-encoded #
  // (p%2523ss), from double-encoded ? (p%253Fss), from double-encoded /
  // (p%252Fss), from double-encoded : (p%253Ass), and from
  // double-encoded @ (p%2540ss). p%2524ss is a password containing the
  // three characters %, 2, and 4 — one decodeURIComponent turn yields
  // %24, not $. Decoding until no % remains would inject a shell
  // parameter into userinfo; expanding $ss (or interpolating into a
  // POSIX shell) would cut `postgresql://u:p` from `ss@h/db?sslmode=require`
  // and drop sslmode. A dollar-only sanitizer that locked p%24ss, or a
  // delimiter-only double-decode check, would still miss this sequence.
  // The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%2524ss@h/db?sslmode=require').url,
    'postgresql://u:p%2524ss@h/db?sslmode=require',
  );
});

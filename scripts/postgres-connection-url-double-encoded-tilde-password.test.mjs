import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded tilde in the password is not decoded into home-directory expansion', () => {
  // Distinct from encoded ~ in the password (p%7Ess, a single-encoded
  // tilde that decodeURIComponent must not run twice and that POSIX
  // shells must not treat as ~ss home-directory expansion), from
  // double-encoded ^ (p%255Ess), from double-encoded ! (p%2521ss), from
  // double-encoded $ (p%2524ss), from double-encoded * (p%252Ass), from
  // double-encoded space (p%2520ss), from double-encoded comma
  // (p%252Css), from double-encoded = (p%253Dss), from double-encoded +
  // (p%252Bss), from double-encoded % (p%2525ss), from double-encoded ;
  // (p%253Bss), from double-encoded & (p%2526ss), from double-encoded #
  // (p%2523ss), from double-encoded ? (p%253Fss), from double-encoded /
  // (p%252Fss), from double-encoded : (p%253Ass), and from
  // double-encoded @ (p%2540ss). p%257Ess is a password containing the
  // three characters %, 7, and E — one decodeURIComponent turn yields
  // %7E, not ~. Decoding until no % remains would inject a tilde into
  // userinfo; expanding ~ss as a home directory would rewrite the
  // password path and drop sslmode. A tilde-only sanitizer that locked
  // p%7Ess, or a delimiter-only double-decode check, would still miss
  // this sequence. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%257Ess@h/db?sslmode=require').url,
    'postgresql://u:p%257Ess@h/db?sslmode=require',
  );
});

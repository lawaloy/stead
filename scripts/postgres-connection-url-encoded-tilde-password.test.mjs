import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded tilde in the password is not treated as home-directory expansion', () => {
  // Distinct from encoded $ (%24, POSIX parameter), encoded bang (%21,
  // history expansion), encoded backtick (%60, command substitution),
  // encoded backslash (%5C, escape), encoded : (%3A, userinfo delimiter),
  // encoded @ (%40, userinfo/host), encoded , (%2C, failover host list),
  // encoded # (%23, fragment), encoded ? (%3F, query), encoded / (%2F,
  // path), encoded ; (%3B, parameter separator), encoded = (%3D,
  // assignment), encoded & (%26, query separator), encoded [ (%5B, IPv6
  // host opener), encoded ] (%5D, IPv6 host closer), encoded space (%20),
  // encoded + (%2B), and encoded % (%25). p%7Ess is a password containing
  // ~. RFC 3986 leaves ~ unreserved, so decode-then-re-encode would emit
  // literal ~; interpolating that into a POSIX shell would expand ~ss as a
  // home directory. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%7Ess@h/db?sslmode=require').url,
    'postgresql://u:p%7Ess@h/db?sslmode=require',
  );
});

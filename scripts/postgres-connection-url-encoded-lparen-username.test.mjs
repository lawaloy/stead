import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded ( in the username is not treated as a grouping opener', () => {
  // Distinct from encoded { in the username (u%7Bser, URI-template
  // opener), encoded } (%7D, URI-template closer), encoded [ (%5B, IPv6
  // host opener), encoded ] (%5D, IPv6 host closer), encoded : (%3A,
  // userinfo delimiter), encoded @ (%40, userinfo/host), encoded | (%7C,
  // alternate-host / pipe), encoded , (%2C, failover host list), encoded
  // # (%23, fragment), encoded ? (%3F, query), and encoded / (%2F, path).
  // u%28ser is a username containing (. RFC 3986 lists ( as a
  // sub-delimiter; regex / function-call sanitizers treat it as a group
  // opener. Decoding then scanning for the first ( (or stripping a
  // parenthetical) would cut `postgresql://u` from
  // `ser:p@h/db?sslmode=require` and drop sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%28ser:p@h/db?sslmode=require').url,
    'postgresql://u%28ser:p@h/db?sslmode=require',
  );
});

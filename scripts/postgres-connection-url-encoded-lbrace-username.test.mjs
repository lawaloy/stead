import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded { in the username is not treated as a URI-template opener', () => {
  // Distinct from encoded [ in the username (u%5Bser, IPv6 host opener),
  // encoded ] (%5D, IPv6 host closer), encoded : (%3A, userinfo
  // delimiter), encoded @ (%40, userinfo/host), encoded | (%7C,
  // alternate-host / pipe), encoded , (%2C, failover host list), encoded
  // # (%23, fragment), encoded ? (%3F, query), and encoded / (%2F, path).
  // u%7Bser is a username containing {. RFC 6570 URI templates treat { as
  // the start of an expression. Decoding then expanding templates would
  // cut `postgresql://u` from `ser:p@h/db?sslmode=require` and drop
  // sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%7Bser:p@h/db?sslmode=require').url,
    'postgresql://u%7Bser:p@h/db?sslmode=require',
  );
});

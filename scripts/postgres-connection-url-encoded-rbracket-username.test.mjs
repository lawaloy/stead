import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded ] in the username is not treated as an IPv6 host closer', () => {
  // Distinct from encoded ] in the password (p%5Dss), encoded [ in the
  // username (u%5Bser, IPv6 host opener), encoded : (%3A, userinfo
  // delimiter), encoded @ (%40, userinfo/host), encoded | (%7C,
  // alternate-host / pipe), encoded , (%2C, failover host list), encoded
  // # (%23, fragment), encoded ? (%3F, query), and encoded / (%2F, path).
  // u%5Dser is a username containing ]. URI parsers treat ] as the end of
  // an IPv6 host literal. Decoding then scanning for ] would cut
  // `postgresql://u` from `ser:p@h/db?sslmode=require` even when [ is
  // still encoded, and drop sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%5Dser:p@h/db?sslmode=require').url,
    'postgresql://u%5Dser:p@h/db?sslmode=require',
  );
});

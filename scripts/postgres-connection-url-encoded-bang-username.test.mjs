import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded bang in the username is not treated as history expansion', () => {
  // Distinct from encoded bang in the password (p%21ss), encoded * in
  // the username (u%2Aser, glob / RFC 6570 explode), encoded ) (u%29ser,
  // grouping closer), encoded ( (u%28ser, grouping opener), encoded {
  // (u%7Bser, URI-template opener), encoded } (%7D, URI-template closer),
  // encoded [ (%5B, IPv6 host opener), encoded ] (%5D, IPv6 host closer),
  // encoded : (%3A, userinfo delimiter), encoded @ (%40, userinfo/host),
  // encoded | (%7C, alternate-host / pipe), encoded , (%2C, failover host
  // list), encoded # (%23, fragment), encoded ? (%3F, query), encoded /
  // (%2F, path), and encoded $ (%24, POSIX parameter). u%21ser is a
  // username containing !. Decoding then interpolating the URL into an
  // interactive bash would expand !ser from history even inside double
  // quotes and replace the username, cutting sslmode. The bytes stay
  // encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%21ser:p@h/db?sslmode=require').url,
    'postgresql://u%21ser:p@h/db?sslmode=require',
  );
});

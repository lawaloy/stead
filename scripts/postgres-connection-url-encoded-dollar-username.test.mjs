import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded $ in the username is not treated as a shell variable', () => {
  // Distinct from encoded $ in the password (p%24ss, POSIX parameter),
  // encoded ! in the username (u%21ser, history expansion), encoded *
  // (u%2Aser, glob wildcard), encoded ( (u%28ser, grouping opener),
  // encoded ) (u%29ser, grouping closer), encoded ` in the password
  // (%60, command substitution), encoded : (%3A, userinfo delimiter),
  // encoded @ (%40, userinfo/host), encoded # (%23, fragment), encoded ?
  // (%3F, query), and encoded / (%2F, path). u%24ser is a username
  // containing $. Decoding then interpolating the URL in a POSIX shell
  // would expand $ser and cut `postgresql://u` from
  // `ser:p@h/db?sslmode=require`, dropping sslmode. The bytes stay
  // encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%24ser:p@h/db?sslmode=require').url,
    'postgresql://u%24ser:p@h/db?sslmode=require',
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded backtick in the username is not treated as command substitution', () => {
  // Distinct from encoded backtick in the password (p%60ss, command
  // substitution), encoded $ in the username (u%24ser, POSIX parameter),
  // encoded * (u%2Aser, glob wildcard), encoded ( (u%28ser, grouping
  // opener), encoded ) (u%29ser, grouping closer), encoded " (%22,
  // quoted-string terminator), encoded ' (%27, single-quote), and encoded
  // \ (%5C, escape). u%60ser is a username containing a backtick.
  // Decoding then interpolating the URL into a POSIX shell would run
  // command substitution on `ser` and cut `postgresql://u` from
  // `ser:p@h/db?sslmode=require`, dropping sslmode. The bytes stay
  // encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%60ser:p@h/db?sslmode=require').url,
    'postgresql://u%60ser:p@h/db?sslmode=require',
  );
});

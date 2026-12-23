import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded greater-than in the username is not treated as shell redirection', () => {
  // Distinct from encoded | in the username (u%7Cser, pipe / alternate
  // host), encoded ! (u%21ser, history expansion), encoded < (u%3Cser,
  // input redirection), encoded * (u%2Aser, glob), encoded ` (u%60ser,
  // command substitution), encoded $ (u%24ser, POSIX parameter), encoded
  // ( (u%28ser, grouping opener), and encoded ) (u%29ser, grouping
  // closer). u%3Eser is a username containing >. Decoding then
  // interpolating the URL into a POSIX shell would redirect stdout onto
  // `ser:p@h/db?sslmode=require`, truncating that path and dropping
  // sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%3Eser:p@h/db?sslmode=require').url,
    'postgresql://u%3Eser:p@h/db?sslmode=require',
  );
});

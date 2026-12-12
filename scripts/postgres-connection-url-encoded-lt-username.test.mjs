import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded less-than in the username is not treated as shell redirection', () => {
  // Distinct from encoded > in the username (u%3Eser, output
  // redirection), encoded | (u%7Cser, pipe / alternate host), encoded !
  // (u%21ser, history expansion), encoded * (u%2Aser, glob), encoded `
  // (u%60ser, command substitution), encoded $ (u%24ser, POSIX
  // parameter), encoded ( (u%28ser, grouping opener), and encoded )
  // (u%29ser, grouping closer). u%3Cser is a username containing <.
  // Decoding then interpolating the URL into a POSIX shell would
  // redirect stdin from `ser:p@h/db?sslmode=require`, truncating that
  // path and dropping sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%3Cser:p@h/db?sslmode=require').url,
    'postgresql://u%3Cser:p@h/db?sslmode=require',
  );
});

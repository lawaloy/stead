import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded greater-than in the password is not treated as shell redirection', () => {
  // Distinct from encoded > in the username (u%3Eser, stdout
  // redirection), encoded < in the username (u%3Cser, stdin
  // redirection), encoded | in the password (p%7Css, pipe / alternate
  // host), encoded ! in the password (p%21ss, history expansion), and
  // encoded caret in the password (p%5Ess, cmd.exe escape). p%3Ess is a
  // password containing >. Decoding then interpolating the URL into a
  // POSIX shell would redirect stdout onto
  // `ss@h/db?sslmode=require`, truncating that path and dropping
  // sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%3Ess@h/db?sslmode=require').url,
    'postgresql://u:p%3Ess@h/db?sslmode=require',
  );
});

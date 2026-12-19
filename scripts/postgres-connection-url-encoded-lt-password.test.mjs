import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded less-than in the password is not treated as shell redirection', () => {
  // Distinct from encoded < in the username (u%3Cser, stdin
  // redirection), encoded > in the password (p%3Ess, stdout
  // redirection), encoded | in the password (p%7Css, pipe / alternate
  // host), encoded ! in the password (p%21ss, history expansion), and
  // encoded caret in the password (p%5Ess, cmd.exe escape). p%3Css is a
  // password containing <. Decoding then interpolating the URL into a
  // POSIX shell would redirect stdin from
  // `ss@h/db?sslmode=require`, truncating that path and dropping
  // sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%3Css@h/db?sslmode=require').url,
    'postgresql://u:p%3Css@h/db?sslmode=require',
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded caret in the password is not treated as a cmd.exe escape', () => {
  // Distinct from encoded caret in the username (u%5Eser, cmd.exe escape
  // / csh history substitution), encoded bang in the password (p%21ss,
  // bash history expansion), encoded | (%7C, pipe / alternate host),
  // encoded $ (%24, POSIX parameter), encoded backtick (%60, command
  // substitution), encoded * (%2A, glob), encoded ~ (%7E, home-directory
  // expansion), encoded ( (%28, grouping opener), and encoded ) (%29,
  // grouping closer). p%5Ess is a password containing ^. RFC 3986 leaves
  // ^ unreserved-adjacent (it is not unreserved); cmd.exe treats ^ as
  // the escape character, and csh/tcsh treat ^foo^bar as history
  // substitution. Decoding then interpolating into cmd.exe would eat the
  // caret and splice `ss@h/db?sslmode=require` onto the next token,
  // dropping sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%5Ess@h/db?sslmode=require').url,
    'postgresql://u:p%5Ess@h/db?sslmode=require',
  );
});

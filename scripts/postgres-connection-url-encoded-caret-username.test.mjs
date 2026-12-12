import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded caret in the username is not treated as a cmd.exe escape', () => {
  // Distinct from encoded bang in the username (u%21ser, bash history
  // expansion), encoded | (%7C, pipe / alternate host), encoded $ (%24,
  // POSIX parameter), encoded backtick (%60, command substitution),
  // encoded * (%2A, glob), encoded ~ (%7E, home-directory expansion),
  // encoded ( (%28, grouping opener), and encoded ) (%29, grouping
  // closer). u%5Eser is a username containing ^. RFC 3986 leaves ^
  // unreserved-adjacent (it is not unreserved); cmd.exe treats ^ as the
  // escape character, and csh/tcsh treat ^foo^bar as history
  // substitution. Decoding then interpolating into cmd.exe would eat the
  // caret and splice `ser:p@h/db?sslmode=require` onto the next token,
  // dropping sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%5Eser:p@h/db?sslmode=require').url,
    'postgresql://u%5Eser:p@h/db?sslmode=require',
  );
});

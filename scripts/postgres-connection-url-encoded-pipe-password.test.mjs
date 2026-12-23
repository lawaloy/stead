import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded | in the password is not treated as a pipe or alternate separator', () => {
  // Distinct from encoded | in the username (u%7Cser, pipe / alternate
  // host), encoded ; in the password (p%3Bss, JDBC/CGI parameter),
  // encoded & in the password (p%26ss, query separator), encoded : in
  // the password (p%3Ass, userinfo delimiter), and encoded ! in the
  // password (p%21ss, history expansion). p%7Css is a password
  // containing |. Some connection-string parsers and POSIX shells treat
  // | as a command or alternate-host separator; decoding before split
  // would cut `postgresql://u:p` from `ss@h/db?sslmode=require` and drop
  // sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%7Css@h/db?sslmode=require').url,
    'postgresql://u:p%7Css@h/db?sslmode=require',
  );
});

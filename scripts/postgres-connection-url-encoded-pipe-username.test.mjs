import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded | in the username is not treated as a pipe or alternate separator', () => {
  // Distinct from encoded ; (%3B, JDBC/CGI parameter separator), encoded &
  // (%26, query separator), encoded : (%3A, userinfo user/password),
  // encoded @ (%40, userinfo/host), encoded ? (%3F, query), encoded #
  // (%23, fragment), and encoded / (%2F, path). u%7Cser is a username
  // containing |. Some connection-string parsers and POSIX shells treat |
  // as a command or alternate-host separator; decoding before split would
  // cut `postgresql://u` from `ser:p@h/db?sslmode=require` and drop
  // sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%7Cser:p@h/db?sslmode=require').url,
    'postgresql://u%7Cser:p@h/db?sslmode=require',
  );
});

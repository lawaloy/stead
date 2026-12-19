import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded ( in the password is not treated as a grouping opener', () => {
  // Distinct from encoded ( in the username (u%28ser, POSIX / regex
  // grouping opener), encoded ) in the username (u%29ser, closer),
  // encoded { in the password (p%7Bss, URI-template / brace opener),
  // encoded } in the password (p%7Dss, closer), and encoded * in the
  // username (u%2Aser, glob). p%28ss is a password containing (. RFC
  // 3986 lists ( as a sub-delimiter; regex / function-call sanitizers
  // treat it as a group opener. Decoding then scanning for the first (
  // (or interpolating into a POSIX subshell) would cut `postgresql://u:p`
  // from `ss@h/db?sslmode=require` and drop sslmode. An opener-only
  // sanitizer that locked ( in the username would still miss the
  // password. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%28ss@h/db?sslmode=require').url,
    'postgresql://u:p%28ss@h/db?sslmode=require',
  );
});

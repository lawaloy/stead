import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded * in the password is not treated as a glob wildcard', () => {
  // Distinct from encoded * in the username (u%2Aser, glob / RFC 6570
  // explode), encoded ? in the password (p%3Fss, query / glob single-char),
  // encoded ( in the password (p%28ss, grouping opener), encoded ) in the
  // password (p%29ss, grouping closer), and encoded { in the password
  // (p%7Bss, URI-template opener). p%2Ass is a password containing *. RFC
  // 3986 lists * as a sub-delimiter; glob / wildcard sanitizers treat it as
  // "match any". Decoding then expanding * (or interpolating into a POSIX
  // glob) would cut `postgresql://u:p` from `ss@h/db?sslmode=require` and
  // drop sslmode. A glob-only sanitizer that locked * in the username would
  // still miss the password. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%2Ass@h/db?sslmode=require').url,
    'postgresql://u:p%2Ass@h/db?sslmode=require',
  );
});

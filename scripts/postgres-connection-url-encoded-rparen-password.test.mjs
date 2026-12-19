import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded ) in the password is not treated as a grouping closer', () => {
  // Distinct from encoded ) in the username (u%29ser, POSIX / regex
  // grouping closer), encoded ( in the password (p%28ss, opener),
  // encoded ( in the username (u%28ser), encoded } in the password
  // (p%7Dss, brace closer), and encoded * in the username (u%2Aser,
  // glob). p%29ss is a password containing ). RFC 3986 lists ) as a
  // sub-delimiter; regex / function-call sanitizers treat it as a group
  // closer. Decoding then scanning for the first ) (or interpolating
  // into a POSIX subshell that had already opened a `(`) would cut
  // `postgresql://u:p` from `ss@h/db?sslmode=require` and drop sslmode.
  // A closer-only sanitizer that locked ) in the username would still
  // miss the password. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%29ss@h/db?sslmode=require').url,
    'postgresql://u:p%29ss@h/db?sslmode=require',
  );
});

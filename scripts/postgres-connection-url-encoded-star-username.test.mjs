import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded * in the username is not treated as a glob wildcard', () => {
  // Distinct from encoded ) in the username (u%29ser, grouping closer),
  // encoded ( (u%28ser, grouping opener), encoded { (u%7Bser, URI-template
  // opener), encoded } (%7D, URI-template closer), encoded [ (%5B, IPv6
  // host opener), encoded ] (%5D, IPv6 host closer), encoded | (%7C,
  // alternate-host / pipe), encoded ? (%3F, query / glob single-char),
  // and encoded / (%2F, path). u%2Aser is a username containing *. RFC
  // 3986 lists * as a sub-delimiter; glob / wildcard sanitizers treat it
  // as "match any". Decoding then expanding * would cut
  // `postgresql://u` from `ser:p@h/db?sslmode=require` and drop sslmode.
  // The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%2Aser:p@h/db?sslmode=require').url,
    'postgresql://u%2Aser:p@h/db?sslmode=require',
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded ; in the password is not decoded into a parameter separator', () => {
  // Distinct from encoded ; in the password (p%3Bss, a single-encoded
  // JDBC / CGI / matrix parameter separator that includes(';') must
  // not reject in userinfo), from encoded & (p%26ss, the query pair
  // separator), from double-encoded & (p%2526ss), from double-encoded
  // # (p%2523ss), from double-encoded ? (p%253Fss), from
  // double-encoded / (p%252Fss), from double-encoded : (p%253Ass),
  // and from double-encoded @ (p%2540ss). p%253Bss is a password
  // containing the three characters %, 3, and B — one
  // decodeURIComponent turn yields %3B, not ;. Decoding twice would
  // inject ; before JDBC/CGI split, cutting userinfo in two and
  // dropping sslmode. A semicolon-only sanitizer that locked p%3Bss,
  // or an ampersand/hash/question/slash/colon/at-only double-decode
  // check, would still miss this sequence. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%253Bss@h/db?sslmode=require').url,
    'postgresql://u:p%253Bss@h/db?sslmode=require',
  );
});

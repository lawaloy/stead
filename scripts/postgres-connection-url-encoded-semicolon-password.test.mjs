import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded ; in the password is not treated as a parameter separator', () => {
  // Distinct from encoded & (%26, query pair), encoded + (%2B,
  // form-urlencoded space), encoded : (%3A, userinfo delimiter), encoded /
  // (%2F, path), encoded ? (%3F, query), encoded # (%23, fragment), encoded
  // @ (%40, userinfo/host), and encoded % (%25, percent). p%3Bss is a
  // password containing ;. JDBC, some CGI parsers, and matrix URIs treat ;
  // as a parameter separator; decoding before split would cut the URL and
  // drop sslmode. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%3Bss@h/db?sslmode=require').url,
    'postgresql://u:p%3Bss@h/db?sslmode=require',
  );
});

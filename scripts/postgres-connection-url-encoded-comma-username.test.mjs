import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded comma in the username is not treated as a host-list separator', () => {
  // Distinct from encoded comma in the password (p%2Css), encoded & (%26,
  // query separator), encoded ; (%3B, JDBC/CGI parameter separator),
  // encoded = (%3D, assignment), encoded / (%2F, path), encoded # (%23,
  // fragment), encoded : (%3A, userinfo user/password), encoded @ (%40,
  // userinfo/host), encoded + (%2B), and encoded space (%20). u%2Cser is a
  // username containing a comma. libpq connection URIs use commas between
  // failover hosts. Decoding then splitting the userinfo on comma would
  // cut the username into a second host before libpq sees it. The bytes
  // stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u%2Cser:p@h/db?sslmode=require').url,
    'postgresql://u%2Cser:p@h/db?sslmode=require',
  );
});

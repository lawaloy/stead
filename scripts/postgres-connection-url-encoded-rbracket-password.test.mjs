import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded ] in the password is not treated as an IPv6 host closer', () => {
  // Distinct from encoded [ (%5B, IPv6 host opener), encoded : (%3A,
  // userinfo delimiter), encoded @ (%40, userinfo/host), encoded , (%2C,
  // failover host list), encoded # (%23, fragment), encoded ? (%3F, query),
  // encoded / (%2F, path), encoded ; (%3B, parameter separator), encoded =
  // (%3D, assignment), encoded & (%26, query separator), encoded + (%2B),
  // encoded space (%20), and encoded % (%25). p%5Dss is a password
  // containing ]. URI parsers treat ] as the end of an IPv6 host literal.
  // Decoding then scanning for ] would cut the password into a host even
  // when [ is still encoded. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%5Dss@h/db?sslmode=require').url,
    'postgresql://u:p%5Dss@h/db?sslmode=require',
  );
});

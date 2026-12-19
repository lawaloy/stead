import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded @ in the password is not decoded into the userinfo delimiter', () => {
  // Distinct from encoded % in the password (p%25ss, which mentions
  // double-decoding %2540 in comments but never supplies those bytes),
  // encoded @ in the password (p%40ss, a single-encoded userinfo/host
  // delimiter), encoded @ in the username (u%40ser), and encoded % in
  // the username. p%2540ss is a password containing the three characters
  // %, 4, and 0 — one decodeURIComponent turn yields %40, not @.
  // Decoding twice would inject @ before the host split, taking
  // `ss@h/db?sslmode=require` as the host and dropping sslmode. A
  // percent-only sanitizer that locked p%25ss would still miss this
  // sequence. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%2540ss@h/db?sslmode=require').url,
    'postgresql://u:p%2540ss@h/db?sslmode=require',
  );
});

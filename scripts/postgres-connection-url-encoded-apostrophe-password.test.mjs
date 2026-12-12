import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded apostrophe in the password is not treated as a quoted-string terminator', () => {
  // Distinct from encoded double quote (%22, double-quoted terminator),
  // encoded space (%20, form-urlencoded plus), encoded + (%2B), encoded %
  // (%25), encoded : (%3A, userinfo delimiter), encoded @ (%40,
  // userinfo/host), encoded , (%2C, failover host list), encoded # (%23,
  // fragment), encoded ? (%3F, query), encoded / (%2F, path), encoded ;
  // (%3B, parameter separator), encoded = (%3D, assignment), encoded &
  // (%26, query separator), encoded [ (%5B, IPv6 host opener), encoded
  // newline (%0A, line feed), encoded $ (%24, POSIX parameter), encoded CR
  // (%0D, line terminator), encoded backslash (%5C, escape), encoded
  // backtick (%60, command substitution), and encoded bang (%21, history
  // expansion). p%27ss is a password containing '. Decoding then wrapping
  // the URL in POSIX single quotes, or interpolating it into SQL, would
  // terminate the quoted string at the password and inject a following
  // host. POSIX single quotes have no escape. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%27ss@h/db?sslmode=require').url,
    'postgresql://u:p%27ss@h/db?sslmode=require',
  );
});

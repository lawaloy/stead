import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

const query = (raw) => libpqConnectionUrl(`postgresql://h/db?${raw}`).url;

test('sslaccept=strict upgrades every weaker sslmode when none is verify-full or disable', () => {
  // Distinct from mixed disable+prefer, where every() is false and neither
  // value is rewritten. prefer and require are both weaker than verify-full.
  assert.equal(
    query('sslmode=prefer&sslmode=require&sslaccept=strict'),
    'postgresql://h/db?sslmode=verify-full&sslmode=verify-full',
  );
});

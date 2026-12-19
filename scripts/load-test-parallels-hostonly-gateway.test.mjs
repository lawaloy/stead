import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./load-test.mjs', import.meta.url));

const run = (args) =>
  spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    timeout: 5_000,
  });

test('the load test refuses the Parallels Desktop host-only gateway before opening a connection', () => {
  // Distinct from 10.211.55.1 (Parallels Desktop Shared Network host
  // gateway), from 192.168.56.1 (VirtualBox default vboxnet0 host-only
  // gateway), from 192.168.64.1 (Lima / Colima / macOS vmnet host), from
  // 192.168.122.1 (libvirt virbr0 NAT gateway), from 10.0.75.1 (Docker
  // Desktop Hyper-V NAT host), and from allowlisted localhost. Parallels
  // Desktop Host-Only uses 10.37.129.0/24 and exposes 10.37.129.1 as
  // that network's host gateway (Shared Network is 10.211.55.1). Node
  // keeps hostname 10.37.129.1, which is not the exact loopback
  // allowlist; a 10.211.55.0/24 or 192.168.56.0/24-only blocklist that
  // still treated the Parallels host-only gateway as local would still
  // miss it. A soak there would hit the Parallels host-only bridge, not
  // the API on localhost.
  const url = 'http://10.37.129.1:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});

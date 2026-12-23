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

test('the load test refuses the LXC/LXD default bridge gateway before opening a connection', () => {
  // Distinct from 172.17.0.1 (Docker docker0 bridge gateway), from
  // 172.18.0.1 (Compose user-defined bridge gateway), from 10.88.0.1
  // (Podman CNI default bridge), from 10.89.0.1 (rootless Podman
  // pasta/slirp4netns bridge), from 10.37.129.1 (Parallels Desktop
  // Host-Only gateway), and from allowlisted localhost. Ubuntu LXC/LXD
  // installs create lxcbr0 (and lxdbr0 on later images) on 10.0.3.0/24
  // and expose 10.0.3.1 as that network's host gateway. Node keeps
  // hostname 10.0.3.1, which is not the exact loopback allowlist; a
  // 172.16.0.0/12 or 10.88.0.0/16-only blocklist that still treated the
  // LXC bridge gateway as local would still miss it. A soak there would
  // hit the LXC/LXD host bridge, not the API on localhost.
  const url = 'http://10.0.3.1:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  assertIosRun,
  githubRepository,
  remoteIos,
  retryGitHubRead,
} from './ios-remote.mjs';
import { runCommand } from './process-utils.mjs';
import { ROOT } from './toolchain.mjs';

// GitHub exposes the configured display name, not the YAML job ID. Derive
// this fixture from the workflow so a rename cannot silently break preflight.
const configurationJob = readFileSync(
  join(ROOT, '.github/workflows/native-ci.yml'),
  'utf8',
).match(/^  config:\r?\n    name: ([^\r\n]+)/m)?.[1];
assert.ok(
  configurationJob,
  'Native CI must declare its configuration check name.',
);

const feature = 'a'.repeat(40),
  base = 'b'.repeat(40),
  tree = 'c'.repeat(40),
  tested = feature;
const branch = 'validation/ios-test';
const fixture = (overrides = {}) => {
  const calls = [],
    saved = new Map();
  let inspected = 0,
    runViews = 0,
    clock = 0;
  const run = {
    headSha: overrides.commit ?? tested,
    headBranch: branch,
    event: 'workflow_dispatch',
    status: 'completed',
    conclusion: 'success',
    url: 'https://github.com/owner/repo/actions/runs/123',
    jobs: [
      configurationJob,
      'build-ios',
      'native-ios',
      'Native Readiness',
      'build-android',
      'native-android',
    ].map((name) => ({
      name,
      status: 'completed',
      conclusion:
        name.includes('android') || name === 'build-ios'
          ? 'skipped'
          : 'success',
    })),
    ...overrides.run,
  };
  const execute = async (command, args, options) => {
    calls.push({ command, args, options });
    if (command === 'git') {
      if (overrides.executeGit) return overrides.executeGit(args, options);
      if (args[0] === 'status') {
        if (overrides.untracked) return '?? scripts/new-file.mjs\n';
        const statusCount = calls.filter(
          (item) => item.command === 'git' && item.args[0] === 'status',
        ).length;
        if (overrides.dirtyAfterSuccess && statusCount > 1)
          return ' M source.js';
        return overrides.dirty ? ' M source.js' : '';
      }
      if (args[0] === 'remote') return 'https://github.com/owner/repo.git';
      if (args[0] === 'rev-parse') {
        if (args[1].endsWith('^{tree}')) return tree;
        return inspected++ && overrides.changedHead ? base : feature;
      }
      return '';
    }
    assert.equal(command, 'gh');
    if (args[0] === 'repo') {
      assert.deepEqual(args, [
        'repo',
        'view',
        'owner/repo',
        '--json',
        'isPrivate',
      ]);
      return JSON.stringify({
        isPrivate: !!overrides.private,
      });
    }
    if (args[0] === 'workflow') {
      if (overrides.dispatchFailure) throw new Error('dispatch rejected');
      return '';
    }
    if (args[1] === 'list')
      return JSON.stringify(
        overrides.missingDispatchedRun
          ? []
          : [
              {
                databaseId: 123,
                headSha: overrides.commit ?? tested,
                url: run.url,
              },
            ],
      );
    if (args.includes('--log')) {
      if (overrides.workflowLogFailure) throw new Error('workflow log missing');
      return 'Assert dashboard visible ... COMPLETED';
    }
    if (args[1] === 'view') {
      if (runViews++ < (overrides.transientRunViews ?? 0))
        throw new Error('TLS handshake timeout');
      return JSON.stringify(run);
    }
    if (args[1] === 'download' && overrides.artifactFailure)
      throw new Error('artifact missing');
    return '';
  };
  const start = () =>
    remoteIos({
      root: '/unused',
      iosEnabled: true,
      execute,
      token: 'test',
      log: () => {},
      sleep: async () => {
        clock += 3_600_000;
      },
      now: () => clock,
      save: (directory, name, value) => saved.set(name, value),
    });
  const result = () => JSON.parse(saved.get('result.json'));
  return { start, calls, saved, result };
};

test('disabled iOS validation stops before invoking Git or GitHub', async () => {
  let calls = 0;
  await assert.rejects(
    remoteIos({
      iosEnabled: false,
      execute: async () => {
        calls++;
      },
    }),
    /disabled by its emergency switch/,
  );
  assert.equal(calls, 0);
});

test('remote iOS tests exactly HEAD, collects evidence, and deletes only its owned ref', async () => {
  const f = fixture();
  const result = await f.start();
  assert.equal(result.status, 'passed');
  assert.equal(result.featureCommit, feature);
  assert.equal(result.baseCommit, undefined);
  assert.equal(result.tree, tree);
  assert.equal(result.testedCommit, tested);
  assert.equal(result.remoteBranchDeleted, true);
  assert.ok(
    f.calls.some(
      ({ args }) =>
        args.includes('--ref') &&
        args.includes(branch) &&
        args.includes('platform=ios'),
    ),
  );
  const pushes = f.calls.filter(
    ({ command, args }) => command === 'git' && args[0] === 'push',
  );
  assert.deepEqual(
    pushes.map(({ args }) => args),
    [
      [
        'push',
        `--force-with-lease=refs/heads/${branch}:`,
        'origin',
        `${tested}:refs/heads/${branch}`,
      ],
      [
        'push',
        `--force-with-lease=refs/heads/${branch}:${tested}`,
        'origin',
        `:refs/heads/${branch}`,
      ],
    ],
  );
  assert.ok(f.saved.get('workflow.log').includes('COMPLETED'));
  assert.ok(
    !f.calls.some(
      ({ command, args }) =>
        command === 'git' &&
        ['fetch', 'merge', 'rebase', 'merge-tree', 'commit-tree'].includes(
          args[0],
        ),
    ),
  );
});

test('dirty checkouts and private repositories never upload source', async () => {
  for (const scenario of [{ dirty: true }, { private: true }]) {
    const f = fixture(scenario);
    await assert.rejects(f.start());
    assert.ok(
      !f.calls.some(({ args }) => ['push', 'workflow'].includes(args[0])),
    );
  }
});

test('untracked source files never upload a remote iOS checkout', async () => {
  const f = fixture({ untracked: true });
  await assert.rejects(f.start(), /untracked source files/);
  assert.ok(
    f.calls.some(
      ({ command, args }) =>
        command === 'git' &&
        args[0] === 'status' &&
        args.includes('--untracked-files=all'),
    ),
  );
  assert.ok(
    !f.calls.some(({ args }) => ['push', 'workflow'].includes(args[0])),
  );
});

test('a checkout that becomes dirty after a green iOS run fails closed and retains the ref', async () => {
  const f = fixture({ dirtyAfterSuccess: true });
  await assert.rejects(f.start(), /untracked source files/);
  assert.equal(f.result().status, 'failed');
  assert.ok(
    f.calls.some(
      ({ command, args }) => command === 'gh' && args[0] === 'workflow',
    ),
    'the green remote run must have been dispatched before the second dirty check',
  );
  assert.ok(
    !f.calls.some(({ args }) => args.includes(`:refs/heads/${branch}`)),
    'the temporary ref must be retained when the checkout changes during validation',
  );
});

test('failed, cancelled, unrelated, skipped and incomplete native runs never produce a pass', async () => {
  for (const run of [
    { conclusion: 'failure' },
    { conclusion: 'cancelled' },
    { headSha: base },
    { headBranch: 'other' },
    { event: 'pull_request' },
    { jobs: [] },
    {
      jobs: [
        { name: 'native-ios', status: 'completed', conclusion: 'skipped' },
      ],
    },
  ]) {
    const f = fixture({ run });
    await assert.rejects(f.start());
    assert.equal(f.result().status, 'failed');
    assert.ok(
      !f.calls.some(({ args }) => args.includes(`:refs/heads/${branch}`)),
    );
    assert.ok(f.saved.has('workflow.log'), 'failure logs must be retained');
  }
});

test('changed source and a rejected dispatch fail and retain the remote ref', async () => {
  for (const scenario of [{ changedHead: true }, { dispatchFailure: true }]) {
    const f = fixture(scenario);
    await assert.rejects(f.start());
    assert.equal(f.result().status, 'failed');
    assert.ok(
      !f.calls.some(({ args }) => args.includes(`:refs/heads/${branch}`)),
    );
  }
});

test('a successful iOS run still fails closed when the workflow log is missing', async () => {
  const f = fixture({ workflowLogFailure: true });
  await assert.rejects(
    f.start(),
    /iOS passed, but evidence collection failed: workflow log missing/,
  );
  assert.equal(f.result().status, 'failed');
  assert.equal(f.saved.has('workflow.log'), false);
  assert.ok(f.result().collectionErrors.length > 0);
  assert.ok(
    !f.calls.some(({ args }) => args.includes(`:refs/heads/${branch}`)),
    'the temporary ref must be retained when evidence is incomplete',
  );
});

test('a successful iOS run passes when journey logs are absent', async () => {
  const f = fixture({ artifactFailure: true });
  const result = await f.start();
  assert.equal(result.status, 'passed');
  assert.equal(result.journeyLogError, 'artifact missing');
  assert.equal(result.remoteBranchDeleted, true);
  assert.ok(f.saved.has('workflow.log'));
});

test('remote polling is bounded and a timed-out remote run is never treated as passed', async () => {
  const f = fixture({ run: { status: 'in_progress', conclusion: '' } });
  await assert.rejects(f.start(), /Timed out waiting/);
  assert.equal(f.result().status, 'failed');
  assert.equal(f.result().runId, 123);
});

test('iOS-only preflight rejects a matrix run that executed Android jobs', () => {
  const sha = 'a'.repeat(40);
  assert.throws(
    () =>
      assertIosRun(
        {
          headSha: sha,
          headBranch: branch,
          event: 'workflow_dispatch',
          status: 'completed',
          conclusion: 'success',
          jobs: [
            configurationJob,
            'build-ios',
            'native-ios',
            'Native Readiness',
            'build-android',
            'native-android',
          ].map((name) => ({
            name,
            status: 'completed',
            conclusion: name === 'build-ios' ? 'skipped' : 'success',
          })),
        },
        { testedCommit: sha, remoteBranch: branch },
      ),
    /Expected build-android to be skipped/,
  );
});

test('iOS-only preflight does not trust workflow success when a required job is missing', () => {
  const sha = 'a'.repeat(40);
  const jobs = [
    configurationJob,
    'build-ios',
    'native-ios',
    'build-android',
    'native-android',
  ].map((name) => ({
    name,
    status: 'completed',
    conclusion:
      name.includes('android') || name === 'build-ios' ? 'skipped' : 'success',
  }));
  assert.throws(
    () =>
      assertIosRun(
        {
          headSha: sha,
          headBranch: branch,
          event: 'workflow_dispatch',
          status: 'completed',
          conclusion: 'success',
          jobs,
        },
        { testedCommit: sha, remoteBranch: branch },
      ),
    /Required job Native Readiness did not pass/,
  );
});

test('iOS-only preflight does not trust workflow success when a required job is still running', () => {
  const sha = 'a'.repeat(40);
  const jobs = [
    configurationJob,
    'build-ios',
    'native-ios',
    'Native Readiness',
    'build-android',
    'native-android',
  ].map((name) => ({
    name,
    status: 'completed',
    conclusion:
      name.includes('android') || name === 'build-ios' ? 'skipped' : 'success',
  }));
  const runningRequiredJob = jobs.map((job) =>
    job.name === 'native-ios'
      ? { ...job, status: 'in_progress', conclusion: null }
      : job,
  );
  assert.throws(
    () =>
      assertIosRun(
        {
          headSha: sha,
          headBranch: branch,
          event: 'workflow_dispatch',
          status: 'completed',
          conclusion: 'success',
          jobs: runningRequiredJob,
        },
        { testedCommit: sha, remoteBranch: branch },
      ),
    /Required job native-ios did not pass/,
  );
});

test('iOS-only preflight does not trust workflow success when a required job failed', () => {
  const sha = 'a'.repeat(40);
  const jobs = [
    configurationJob,
    'build-ios',
    'native-ios',
    'Native Readiness',
    'build-android',
    'native-android',
  ].map((name) => ({
    name,
    status: 'completed',
    conclusion:
      name.includes('android') || name === 'build-ios' ? 'skipped' : 'success',
  }));
  const failedRequiredJob = jobs.map((job) =>
    job.name === 'native-ios' ? { ...job, conclusion: 'failure' } : job,
  );
  assert.throws(
    () =>
      assertIosRun(
        {
          headSha: sha,
          headBranch: branch,
          event: 'workflow_dispatch',
          status: 'completed',
          conclusion: 'success',
          jobs: failedRequiredJob,
        },
        { testedCommit: sha, remoteBranch: branch },
      ),
    /Required job native-ios did not pass/,
  );
});

test('iOS-only preflight does not trust workflow success when the dedicated iOS build ran', () => {
  const sha = 'a'.repeat(40);
  const jobs = [
    configurationJob,
    'build-ios',
    'native-ios',
    'Native Readiness',
    'build-android',
    'native-android',
  ].map((name) => ({
    name,
    status: 'completed',
    conclusion: name.includes('android') ? 'skipped' : 'success',
  }));
  assert.throws(
    () =>
      assertIosRun(
        {
          headSha: sha,
          headBranch: branch,
          event: 'workflow_dispatch',
          status: 'completed',
          conclusion: 'success',
          jobs,
        },
        { testedCommit: sha, remoteBranch: branch },
      ),
    /Expected build-ios to be skipped/,
  );
});

test('iOS-only preflight does not trust workflow success when a required job was skipped', () => {
  const sha = 'a'.repeat(40);
  const jobs = [
    configurationJob,
    'build-ios',
    'native-ios',
    'Native Readiness',
    'build-android',
    'native-android',
  ].map((name) => ({
    name,
    status: 'completed',
    conclusion:
      name.includes('android') || name === 'build-ios' ? 'skipped' : 'success',
  }));
  const skippedRequiredJob = jobs.map((job) =>
    job.name === 'Native Readiness' ? { ...job, conclusion: 'skipped' } : job,
  );
  assert.throws(
    () =>
      assertIosRun(
        {
          headSha: sha,
          headBranch: branch,
          event: 'workflow_dispatch',
          status: 'completed',
          conclusion: 'success',
          jobs: skippedRequiredJob,
        },
        { testedCommit: sha, remoteBranch: branch },
      ),
    /Required job Native Readiness did not pass/,
  );
});

test('iOS-only preflight fails closed when Android jobs are omitted from the payload', () => {
  const sha = 'a'.repeat(40);
  const jobs = [
    configurationJob,
    'build-ios',
    'native-ios',
    'Native Readiness',
  ].map((name) => ({
    name,
    status: 'completed',
    conclusion: name === 'build-ios' ? 'skipped' : 'success',
  }));
  assert.throws(
    () =>
      assertIosRun(
        {
          headSha: sha,
          headBranch: branch,
          event: 'workflow_dispatch',
          status: 'completed',
          conclusion: 'success',
          jobs,
        },
        { testedCommit: sha, remoteBranch: branch },
      ),
    /Expected build-android to be skipped/,
  );
});

test('an invalid git SHA is rejected before any remote upload', async () => {
  const f = fixture({
    executeGit: async (args) => {
      if (args[0] === 'status') return '';
      if (args[0] === 'rev-parse') return 'not-a-commit-sha\n';
      throw new Error(`unexpected git ${args[0]}`);
    },
  });
  await assert.rejects(f.start(), /invalid commit\/tree SHA/);
  assert.ok(
    !f.calls.some(
      ({ command, args }) =>
        (command === 'git' && args[0] === 'push') ||
        (command === 'gh' && args[0] === 'workflow'),
    ),
    'an invalid SHA must not upload source or dispatch a workflow',
  );
});

test('an invalid tree SHA is rejected before any remote upload', async () => {
  const f = fixture({
    executeGit: async (args) => {
      if (args[0] === 'status') return '';
      if (args[0] === 'remote') return 'https://github.com/owner/repo.git';
      if (args[0] === 'rev-parse' && args[1]?.endsWith('^{tree}'))
        return 'not-a-tree-sha\n';
      if (args[0] === 'rev-parse') return `${feature}\n`;
      throw new Error(`unexpected git ${args[0]}`);
    },
  });
  await assert.rejects(f.start(), /invalid commit\/tree SHA/);
  assert.ok(
    !f.calls.some(
      ({ command, args }) =>
        (command === 'git' && args[0] === 'push') ||
        (command === 'gh' && args[0] === 'workflow'),
    ),
    'an invalid tree SHA must not upload source or dispatch a workflow',
  );
});

test('a dispatched iOS run that never appears for the uploaded SHA is a failed preflight', async () => {
  const f = fixture({ missingDispatchedRun: true });
  await assert.rejects(f.start(), /Timed out finding the dispatched workflow/);
  assert.equal(f.result().status, 'failed');
  assert.equal(
    f.calls.filter(({ args }) => args[0] === 'workflow').length,
    1,
    'discovery timeout must not dispatch twice',
  );
  assert.ok(
    !f.calls.some(({ args }) => args.includes(`:refs/heads/${branch}`)),
    'the temporary ref must be retained for investigation',
  );
});

test('read-only GitHub queries retry transient transport failures without repeating mutations', async () => {
  const delays = [];
  let attempts = 0;
  assert.equal(
    await retryGitHubRead(
      async () => {
        if (attempts++ < 2) throw new Error('TLS handshake timeout');
        return 'recovered';
      },
      { sleep: async (milliseconds) => delays.push(milliseconds) },
    ),
    'recovered',
  );
  assert.deepEqual(delays, [1_000, 2_000]);
  await assert.rejects(
    retryGitHubRead(async () => {
      throw new Error('permission denied');
    }),
    /permission denied/,
  );
  const exhausted = [];
  await assert.rejects(
    retryGitHubRead(
      async () => {
        throw new Error('TLS handshake timeout');
      },
      { sleep: async (milliseconds) => exhausted.push(milliseconds) },
    ),
    /TLS handshake timeout/,
  );
  assert.deepEqual(exhausted, [1_000, 2_000, 4_000]);

  const f = fixture({ transientRunViews: 1 });
  assert.equal((await f.start()).status, 'passed');
  assert.equal(
    f.calls.filter(({ args }) => args[0] === 'workflow').length,
    1,
    'a read retry must never dispatch twice',
  );
});

test('repository URL parsing accepts GitHub HTTPS and SSH without accepting other hosts or options', () => {
  for (const url of [
    'https://github.com/owner/repo.git',
    'git@github.com:owner/repo.git',
    'https://github.com/owner/repo',
  ])
    assert.equal(githubRepository(url), 'owner/repo');
  for (const url of [
    'https://github.com.evil/owner/repo',
    '--option',
    'https://token@github.com/owner/repo',
    'git@other:owner/repo.git',
  ])
    assert.throws(() => githubRepository(url));
});

test('a diverged main is never combined with the real checked-out feature commit', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'stead-ios-snapshot-'));
  const git = async (...args) =>
    (
      await runCommand('git', args, {
        cwd: directory,
        quiet: true,
        stdoutOnly: true,
      })
    ).trim();
  try {
    await git('init', '-b', 'main');
    await git('config', 'user.name', 'Test');
    await git('config', 'user.email', 'test@example.invalid');
    writeFileSync(join(directory, 'shared'), 'original\n');
    await git('add', '.');
    await git('commit', '-m', 'base');
    await git('switch', '-c', 'feature');
    writeFileSync(join(directory, 'shared'), 'feature version\n');
    await git('add', '.');
    await git('commit', '-m', 'feature');
    const featureCommit = await git('rev-parse', 'HEAD');
    await git('switch', 'main');
    writeFileSync(join(directory, 'shared'), 'conflicting main version\n');
    await git('add', '.');
    await git('commit', '-m', 'main');
    await git('switch', 'feature');
    const f = fixture({
      commit: featureCommit,
      executeGit: async (args) => {
        if (args[0] === 'remote') return 'https://github.com/owner/repo.git';
        if (args[0] === 'push') return '';
        assert.ok(
          ['status', 'rev-parse'].includes(args[0]),
          'validation must only inspect the checkout',
        );
        return git(...args);
      },
    });
    const result = await f.start();
    assert.equal(result.testedCommit, featureCommit);
    assert.equal(
      result.tree,
      await git('rev-parse', `${featureCommit}^{tree}`),
    );
    assert.equal(await git('rev-parse', 'HEAD'), featureCommit);
    assert.equal(await git('status', '--porcelain'), '');
    assert.equal(
      readFileSync(join(directory, 'shared'), 'utf8').trim(),
      'feature version',
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

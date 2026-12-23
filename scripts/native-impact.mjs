import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';

// Build tools (including Metro and Babel) can be devDependencies too. Only
// exempt isolated lint updates, including dependencies nested under them.
const lintPackage =
  /^(?:@(?:typescript-eslint|eslint)\/[^/]+|typescript-eslint|eslint(?:-[^/]+)?)(?:\/node_modules\/|$)/;

const withoutLint = ({ devDependencies, ...rest }) => ({
  ...rest,
  devDependencies: Object.fromEntries(
    Object.entries(devDependencies ?? {}).filter(
      ([name]) => !lintPackage.test(name),
    ),
  ),
});

const nativeInputs = (path, value) => {
  if (path.endsWith('/package.json')) return withoutLint(value);
  if (value.lockfileVersion !== 3 || !value.packages?.['']) {
    throw new Error('Unsupported dependency lockfile');
  }
  const packages = { ...value.packages, '': withoutLint(value.packages['']) };
  for (const [key, entry] of Object.entries(packages)) {
    if (
      key.startsWith('node_modules/') &&
      lintPackage.test(key.slice('node_modules/'.length)) &&
      entry.dev === true &&
      !entry.hasInstallScript &&
      !entry.link
    ) {
      delete packages[key];
    }
  }
  return { ...value, packages };
};

export const onlyLintChanges = (files, read) =>
  files.length > 0 &&
  files.every((file) =>
    /^(?:api|mobile)\/package(?:-lock)?\.json$/.test(file),
  ) &&
  files.every((file) => {
    const [before, after] = read(file);
    return (
      before &&
      after &&
      isDeepStrictEqual(nativeInputs(file, before), nativeInputs(file, after))
    );
  });

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const base = process.argv[2];
  const git = (...args) =>
    execFileSync('git', args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  let lintOnly = false;
  try {
    if (!/^[a-f0-9]{40}$/.test(base)) throw new Error('Missing base SHA');
    const files = git(
      'diff',
      '--name-only',
      '--no-renames',
      '-z',
      base,
      'HEAD',
      '--',
    )
      .split('\0')
      .filter(Boolean);
    lintOnly = onlyLintChanges(files, (file) =>
      [base, 'HEAD'].map((ref) => JSON.parse(git('show', `${ref}:${file}`))),
    );
  } catch {
    // A shallow checkout may not contain the base of a multi-commit push.
    console.warn('Could not verify a lint-only diff. Running both platforms.');
  }
  console.log(lintOnly ? 'false' : 'true');
}

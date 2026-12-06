import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Emit the fixture bytes verbatim, including its chosen line endings.
export function writeCommandStub(directory, name, windowsName, stdout = '') {
  mkdirSync(directory, { recursive: true });
  const windows = process.platform === 'win32';
  const executable = join(directory, windows ? windowsName : name);
  writeFileSync(`${executable}.stdout`, stdout);
  writeFileSync(
    executable,
    windows ? '@type "%~f0.stdout"\r\n' : '#!/bin/sh\ncat "$0.stdout"\n',
    { mode: 0o755 },
  );
  return executable;
}

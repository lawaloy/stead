import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { downloadArchive, verifyArchive } from './archive-utils.mjs';
import { ROOT } from './toolchain.mjs';

// The settings plugin used by @react-native/gradle-plugin, including its
// upstream marker, Gradle variant metadata, implementation POM and JAR.
const version = '1.0.0';
const implementation = 'org.gradle.toolchains';
const marker = implementation + '.foojay-resolver-convention';
const files = [
  [
    marker,
    marker + '.gradle.plugin',
    'pom',
    'f133249a18754ae6a1d2701d00d849b1afba7b0683ddb5fc1b18a70071cec2fa',
  ],
  [
    implementation,
    'foojay-resolver',
    'pom',
    '9bc48b49e422d9edabc396ac18d8b041dfc22212d7fae8e35667d285d481029a',
  ],
  [
    implementation,
    'foojay-resolver',
    'module',
    '6190cf0e42e664c11e1ac0a785699ab02b549cea34392c679f36d8a2c550fcb9',
  ],
  [
    implementation,
    'foojay-resolver',
    'jar',
    '78b86a47dfdf7697c9bd15da78983fd80da7247d6e02fc106bdf07e0388b60a8',
  ],
];

export async function prepareFoojayRepository() {
  const root = join(ROOT, '.tmp/android-foojay');
  const repository = join(root, 'repository');
  for (const [group, artifact, extension, sha256] of files) {
    const path = `${group.replaceAll('.', '/')}/${artifact}/${version}/${artifact}-${version}.${extension}`;
    const file = join(repository, path);
    if (existsSync(file)) {
      await verifyArchive(file, sha256);
    } else {
      await mkdir(dirname(file), { recursive: true });
      await downloadArchive('https://plugins.gradle.org/m2/' + path, file, {
        sha256,
      });
    }
  }
  const init = join(root, 'repository.init.gradle');
  const uri = pathToFileURL(repository).href.replaceAll("'", '%27');
  await writeFile(
    init,
    `gradle.beforeSettings { settings ->
    if (settings.settingsDir.name != 'gradle-plugin' || settings.settingsDir.parentFile?.name != '@react-native') return
    settings.pluginManagement.repositories.maven {
        name = 'SteadFoojay'
        url = new URI('${uri}')
        content {
            includeVersion('${marker}', '${marker}.gradle.plugin', '${version}')
            includeVersion('${implementation}', 'foojay-resolver', '${version}')
        }
    }
}
`,
  );
  return init;
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  await prepareFoojayRepository();
}

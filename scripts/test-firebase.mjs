import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const env = { ...process.env };
// Firebase's verbose mode prints the complete child environment. Keep inherited
// DEBUG settings out of this local test runner's console output.
delete env.DEBUG;
env.FIREBASE_EMULATORS_PATH = join(root, '.tools', 'firebase-emulators');
env.XDG_CONFIG_HOME = join(root, '.tools', 'firebase-config');
mkdirSync(env.FIREBASE_EMULATORS_PATH, { recursive: true });
mkdirSync(env.XDG_CONFIG_HOME, { recursive: true });
const localJava = join(root, '.tools', 'java21');
if (!env.JAVA_HOME && existsSync(localJava)) {
  const candidate = readdirSync(localJava, { withFileTypes: true }).find(entry => entry.isDirectory()
    && existsSync(join(localJava, entry.name, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')));
  if (candidate) env.JAVA_HOME = join(localJava, candidate.name);
}
if (env.JAVA_HOME) env.PATH = `${join(env.JAVA_HOME, 'bin')}${delimiter}${env.PATH ?? ''}`;
const cli = join(root, 'node_modules', 'firebase-tools', 'lib', 'bin', 'firebase.js');
const result = spawnSync(process.execPath, [cli, 'emulators:exec', '--only', 'firestore', '--project', 'demo-wordship-local',
  'npm run test:firebase:unit'], { cwd: root, env, stdio: 'inherit', windowsHide: true });
if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;

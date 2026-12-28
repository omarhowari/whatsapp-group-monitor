/* Runs pure-Java unit tests for the Android logic (Analyzer, SchedulePlanner)
   using only the JDK found in the external Android toolchain. No android.jar needed.
   Usage: npm run android:test */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(scriptDir, '..');
const androidDir = path.join(root, 'android');
const toolRoot = process.env.ANDROID_BUILD_DIR || 'C:\\Users\\Ammar\\AndroidBuild';
const outDir = path.join(androidDir, 'build', 'test-classes');

function findFile(dir, name, depth) {
  if (depth > 8) return null;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const e of entries) {
    if (e.isFile() && e.name.toLowerCase() === name.toLowerCase()) return path.join(dir, e.name);
  }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    if (e.name === 'node_modules' || e.name === 'release' || e.name === 'build' || e.name === '.git') continue;
    const r = findFile(path.join(dir, e.name), name, depth + 1);
    if (r) return r;
  }
  return null;
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', windowsHide: true });
  if (r.error) throw new Error(`${path.basename(cmd)}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${path.basename(cmd)} exited with ${r.status}`);
}

function main() {
  const javacExe = findFile(toolRoot, 'javac.exe', 0);
  const javaExe = findFile(toolRoot, 'java.exe', 0);
  if (!javacExe || !javaExe) throw new Error('JDK not found under ' + toolRoot);

  const pkgDir = path.join(androidDir, 'java', 'com', 'wgmonitor', 'app');
  const testDir = path.join(androidDir, 'test', 'com', 'wgmonitor', 'app');
  const sources = [
    path.join(pkgDir, 'Analyzer.java'),
    path.join(pkgDir, 'SchedulePlanner.java'),
    path.join(pkgDir, 'Version.java'),
    path.join(pkgDir, 'GroupNoticeFilter.java'),
    path.join(testDir, 'AndroidLogicTest.java'),
  ];
  for (const s of sources) {
    if (!fs.existsSync(s)) throw new Error('Missing source: ' + s);
  }

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  console.log('Compiling Android logic tests...');
  run(javacExe, ['-encoding', 'UTF-8', '-nowarn', '-d', outDir, ...sources]);
  console.log('Running tests...');
  run(javaExe, ['-Dfile.encoding=UTF-8', '-cp', outDir, 'com.wgmonitor.app.AndroidLogicTest']);
}

try {
  main();
} catch (err) {
  console.error('ANDROID TEST ERROR:', (err && err.message) || err);
  process.exit(1);
}

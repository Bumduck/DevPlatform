import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../src/cli/index.mjs', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

function temporaryDirectory(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'devplatform cli '));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return cwd;
}

function run(cwd, args, status, path = cwd) {
  const env = { PATH: path, TEST_SECRET: 'private-marker' };
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd, env, encoding: 'utf8', timeout: 10000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, status, result.stderr);
  assert.equal(status === 0 ? result.stderr : result.stdout, '');
  const output = status === 0 ? result.stdout : result.stderr;
  assert.ok(!output.includes(cwd));
  assert.doesNotMatch(output, /private-marker/);
  return output.trim();
}

test('help is the default and lists all commands without Git', t => {
  const cwd = temporaryDirectory(t);
  const help = run(cwd, ['help'], 0);
  assert.equal(run(cwd, [], 0), help);
  assert.match(help, /help.*version.*doctor/s);
});

test('version reads the package version independently of cwd and Git', t => {
  assert.equal(run(temporaryDirectory(t), ['version'], 0), pkg.version);
});

test('doctor reports real versions without changing a temporary repository', t => {
  const cwd = temporaryDirectory(t);
  const env = { PATH: process.env.PATH };
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  const git = (...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' });
  git('init', '--quiet');
  const version = git('--version').match(/\d+/g).slice(0, 3).join('.');
  const output = run(cwd, ['doctor'], 0, env.PATH);
  assert.equal(output, `Node.js ${process.versions.node}\nGit ${version}`);
  assert.equal(git('status', '--porcelain'), '');
});

test('doctor fails clearly when PATH contains no Git', t => {
  assert.match(run(temporaryDirectory(t), ['doctor'], 1), /Git not found.*PATH/);
});

test('unknown commands are rejected without echoing user input', t => {
  assert.match(run(temporaryDirectory(t), ['private-marker'], 2), /Unknown command/);
});

for (const command of ['help', 'version', 'doctor']) {
  test(`${command} rejects unexpected arguments`, t => {
    assert.match(run(temporaryDirectory(t), [command, 'private-marker'], 2), /Unexpected arguments/);
  });
}

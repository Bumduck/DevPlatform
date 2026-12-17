import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = name => readFileSync(join(root, name), 'utf8');

function isolated(t) {
  const dir = mkdtempSync(join(tmpdir(), 'G02 검증 '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, HOME: dir };
  if (process.platform === 'win32') {
    env.SystemRoot = process.env.SystemRoot;
    env.USERPROFILE = dir;
    env.TEMP = dir;
    env.TMP = dir;
  }
  function run(cwd, command, ...args) {
    return execFileSync(command, args, { env, cwd, encoding: 'utf8', timeout: 15000 }).trim();
  }
  return { dir, run };
}

test('version and both example paths agree with instructions, no package dependencies', () => {
  const pkg = JSON.parse(read('package.json'));
  for (const field of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    assert.deepEqual(pkg[field] ?? {}, {});
  }
  for (const name of ['README.md', 'docs/releases/v0.2-rc.md']) {
    const text = read(name);
    assert.ok(text.includes(pkg.version));
    for (const profile of ['game', 'game-engine']) {
      assert.ok(text.includes('examples/' + profile + '.json'));
      assert.equal(JSON.parse(read('examples/' + profile + '.json')).project.profile, profile);
    }
  }
});

test('minimal CLI without agent files or .git supports manual edits and re-export', t => {
  const { dir, run } = isolated(t);
  for (const item of ['src', 'package.json', 'schemas', 'examples', 'templates']) {
    cpSync(join(root, item), join(dir, item), { recursive: true });
  }
  const cli = (...args) => run(dir, process.execPath, 'src/cli/index.mjs', ...args);
  assert.match(cli('help'), /export/);
  assert.equal(cli('version'), JSON.parse(read('package.json')).version);
  assert.match(cli('doctor'), /Git \d+/);
  for (const name of ['game', 'game-engine']) {
    const json = JSON.parse(cli('export', 'examples/' + name + '.json', 'json'));
    json.handover.completed.push('직접 검토 완료');
    json.handover.next = '새 담당자가 기준 SHA 확인';
    writeFileSync(join(dir, name + '.json'), JSON.stringify(json));
    const brief = cli('export', name + '.json');
    assert.match(brief, /직접 검토 완료/);
    assert.match(brief, /새 담당자가 기준 SHA 확인/);
  }
});

test('a temporary project builds, tests and runs independently of the handover tool', t => {
  const { dir, run } = isolated(t);
  const repo = join(dir, 'sample');
  mkdirSync(repo);
  const git = (...args) => run(repo, 'git', ...args);
  const node = (...args) => run(repo, process.execPath, ...args);
  git('init', '--quiet');
  writeFileSync(join(repo, 'build.mjs'), "import {copyFileSync} from 'node:fs'; copyFileSync('src.mjs', 'app.mjs');");
  writeFileSync(join(repo, 'src.mjs'), 'export const items = JSON.parse(\'{"items":3}\').items; console.log(items);');
  writeFileSync(join(repo, 'save.test.mjs'), "import {items} from './app.mjs'; import assert from 'node:assert/strict'; assert.equal(items, 3);");
  function verifyProject() {
    node('build.mjs');
    assert.match(node('--test', '--test-reporter=tap', 'save.test.mjs'), /# pass 1\b/);
    assert.equal(node('app.mjs'), '3');
  }
  verifyProject();
  git('add', '--', 'build.mjs', 'src.mjs', 'app.mjs', 'save.test.mjs');
  const before = git('status', '--porcelain');
  const input = JSON.parse(read('examples/game.json'));
  input.project.canonicalRepoPath = repo;
  input.task.scope = [{ schemaVersion: 1, kind: 'file', path: 'src.mjs' }];
  input.handover.checks = ['node build.mjs', 'node --test', 'node app.mjs'];
  const source = join(dir, 'input.json');
  const brief = join(dir, 'brief.md');
  writeFileSync(source, JSON.stringify(input));
  node(join(root, 'src/cli/index.mjs'), 'export', source, 'markdown', brief);
  const text = readFileSync(brief, 'utf8');
  assert.match(text, /node build.mjs/);
  assert.ok(!text.includes(repo));
  assert.equal(git('status', '--porcelain'), before);
  git('diff', '--exit-code');
  verifyProject();
});

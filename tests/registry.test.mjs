import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { sandbox } from './helpers/local.mjs';
import { stateStore } from '../src/adapters/state-store.mjs';
import { checkState } from '../src/application/registry.mjs';

test('two projects survive fresh CLI processes with isolated tasks and histories', t => {
  const { register, run, init, repo, git } = sandbox(t);
  const p = register();
  run('project', 'add', 'engine', init('engine'), 'game-engine');
  assert.equal(run('project', 'list').length, 2);
  assert.deepEqual(run('project', 'show', 'game'), p);
  for (const id of ['game', 'engine']) run('task', 'add', id, 'T1', id + ' 개발', 'src');
  run('task', 'move', 'game', 'T1', 'PLANNED');
  const { task, history } = run('task', 'show', 'game', 'T1');
  assert.equal(task.status, 'PLANNED');
  assert.equal(task.baseSha, git(repo, 'rev-parse', 'HEAD'));
  assert.deepEqual(history.map(e => e.status), ['DRAFT', 'PLANNED']);
  assert.equal(run('task', 'list', 'engine')[0].status, 'DRAFT');
  assert.equal(git(repo, 'status', '--porcelain'), '');
});

test('duplicate paths, ids, unsafe inputs and unsupported profiles never reach disk', t => {
  const { register, run, fail, init, file, repo } = sandbox(t);
  register();
  run('task', 'add', 'game', 'T1', '테스트', 'src');
  const before = readFileSync(file);
  const other = init('other');
  fail('project', 'add', 'g2', repo, 'game');
  fail('project', 'add', 'GAME', other, 'game');
  fail('project', 'add', 'g2', other, 'bad');
  fail('project', 'add', 'g2', other, 'game', 'absent');
  fail('task', 'add', 'game', 't1', 'title', 'src');
  fail('task', 'add', 'game', 't2', 'title', '../outside');
  fail('task', 'add', 'game', 't2', 'token=example', 'src');
  fail('task', 'add', 'other', 't2', 'title', 'src');
  assert.deepEqual(readFileSync(file), before);
});

test('a stored plan requires the exact hash and rejects invalid transitions', t => {
  const { run, fail, register } = sandbox(t);
  register();
  run('task', 'add', 'game', 'T', 'title', 'src');
  const move = ['task', 'move', 'game', 'T'];
  fail(...move, 'RUNNING');
  const old = run(...move, 'PLANNED');
  run(...move, 'DRAFT');
  const current = run(...move, 'PLANNED');
  fail('task', 'approve', 'game', 'T', old.planHash, 'user');
  run('task', 'approve', 'game', 'T', current.planHash, 'user');
  fail(...move, 'RESERVED');
  assert.equal(run(...move, 'CANCELLED').history.at(-2).approval.actor, 'user');
});

test('corrupt, newer or inconsistent state fails closed on read and write', t => {
  const { register, file, fail, run } = sandbox(t);
  register();
  run('task', 'add', 'game', 'T', 'title', 'src');
  const state = JSON.parse(readFileSync(file));
  state.projects[0].tasks[0].task.status = 'APPROVED';
  for (const bad of ['{', '{"schemaVersion":2}', JSON.stringify(state), Buffer.from([255])]) {
    writeFileSync(file, bad);
    fail('project', 'list');
    fail('task', 'add', 'game', 'U', 'title', 'src');
    assert.deepEqual(readFileSync(file), Buffer.from(bad));
  }
});

test('atomic replacement failure and invalid updates preserve the prior snapshot', t => {
  const { register, home, file } = sandbox(t);
  register();
  const before = readFileSync(file);
  const store = stateStore(home, checkState, () => { throw Error('disk full'); });
  assert.throws(() => store.update(s => { s.projects = []; }), /disk full/);
  assert.throws(() => store.update(s => { s.schemaVersion++; }), /UNSUPPORTED_VERSION/);
  assert.deepEqual(readFileSync(file), before);
  assert.equal(existsSync(join(home, 'writer.lock')), false);
});

test('second writer in a separate process cannot acquire the lock', t => {
  const { register, home, fail, run } = sandbox(t);
  register();
  stateStore(home, checkState).update(() => {
    assert.equal(fail('task', 'add', 'game', 'T', 'title', 'src'), 'WRITER_LOCKED');
    assert.equal(run('project', 'list').length, 1);
  });
  assert.deepEqual(run('task', 'list', 'game'), []);
});

test('a data directory within the target repo is rejected before writing', t => {
  const { repo, env, fail } = sandbox(t);
  env.DEVPLATFORM_HOME = join(repo, 'state');
  fail('project', 'add', 'game', repo, 'game');
  assert.equal(existsSync(env.DEVPLATFORM_HOME), false);
});

test('ambiguous keys, invalid base, overlapping roots and reversed history are refused', t => {
  const { register, file, home, run, fail } = sandbox(t);
  register();
  run('task', 'add', 'game', 'T', 'title', 'src');
  run('task', 'move', 'game', 'T', 'PLANNED');
  const text = readFileSync(file, 'utf8');
  const corrupt = change => {
    const copy = JSON.parse(text);
    change(copy.projects[0]);
    return JSON.stringify(copy);
  };
  for (const input of [
    text.trim().slice(0, -1) + ',"pro\\u006aects":[]}',
    corrupt(e => { e.project.baseRef = '../main'; }),
    corrupt(e => { e.project.canonicalRepoPath = join(home, 'inside'); }),
    corrupt(e => { e.tasks[0].history[1].at = '2000-01-01T00:00:00.000Z'; }),
  ]) {
    writeFileSync(file, input);
    fail('project', 'list');
    fail('task', 'add', 'game', 'U', 'title', 'src');
    assert.equal(readFileSync(file, 'utf8'), input);
  }
});

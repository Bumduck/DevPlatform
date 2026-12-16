import test from 'node:test';
import assert from 'node:assert/strict';
import { doctor } from '../src/application/doctor.mjs';

const git = { status: 'ok', version: '2.47.3' };

test('doctor accepts Node 22.0.0 and checks Git', () => {
  const result = doctor({ nodeVersion: '22.0.0', checkGit: () => git });
  assert.deepEqual(result, { ok: true, nodeVersion: '22.0.0', nodeSupported: true, git });
});

test('doctor still checks Git when Node is too old', () => {
  const result = doctor({ nodeVersion: '21.7.3', checkGit: () => git });
  assert.equal(result.ok, false);
  assert.equal(result.nodeSupported, false);
  assert.deepEqual(result.git, git);
});

for (const status of ['missing', 'failed']) {
  test(`doctor fails if Git is ${status}`, () => {
    const result = doctor({ nodeVersion: '24.0.0', checkGit: () => ({ status }) });
    assert.equal(result.ok, false);
    assert.equal(result.git.status, status);
  });
}

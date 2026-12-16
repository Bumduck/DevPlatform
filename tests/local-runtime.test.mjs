import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretGitVersion } from '../src/adapters/local-runtime.mjs';

test('only the numeric Git release is exposed for platform and prerelease builds', () => {
  for (const suffix of ['.windows.1\r\n', ' (Apple Git-145)\n', '-rc0', ' private-marker']) {
    const result = interpretGitVersion({ status: 0, stdout: 'git version 2.44.0' + suffix });
    assert.deepEqual(result, { status: 'ok', version: '2.44.0' });
  }
});

test('bad output, nonzero status and process errors fail without raw diagnostics', () => {
  for (const result of [
    { status: 0, stdout: 'private-marker 2.44.0' },
    { status: 0, stdout: 'git version unknown' },
    { status: 1, stdout: 'git version 2.44.0', stderr: 'private-marker' },
    { status: null, error: new Error('private-marker') },
  ]) {
    assert.deepEqual(interpretGitVersion(result), { status: 'failed' });
  }
});

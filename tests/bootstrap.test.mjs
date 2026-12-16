import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkFiles, checkRequirementIds, requiredFiles } from '../scripts/check-bootstrap.mjs';

test('required bootstrap files exist and are nonempty', () => assert.deepEqual(checkFiles(), []));
test('requirements contain 30 ordered unique IDs', () => assert.equal(checkRequirementIds(), true));
test('missing files detected in empty temporary directory', () => {
  const dir = mkdtempSync(join(tmpdir(), 'devplatform-bootstrap-'));
  try { assert.deepEqual(checkFiles(dir), requiredFiles); }
  finally { rmSync(dir, {recursive:true,force:true}); }
});

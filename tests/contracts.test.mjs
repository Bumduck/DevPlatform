import test from 'node:test';
import assert from 'node:assert/strict';
import { validate } from '../src/domain/contracts.mjs';
import { project, task, evidence, candidate, time, approval } from './fixtures/records.mjs';

const common = { schemaVersion: 1, taskId: task.id };
const records = {
  Handover: { schemaVersion: 1, completed: [], remaining: [], blockers: [], next: 'review', checks: ['test'], evidence: [] },
  Project: project, Task: task, Scope: task.scope[0], Evidence: evidence,
  Candidate: candidate, Approval: approval,
  Dependency: { ...common, dependsOn: 'T0' },
  Reservation: { ...common, projectId: 'demo', owner: 'local', normalizedPaths: ['src/save'],
    acquiredAt: time, token: 'lease-1', generation: 1 },
  Execution: { ...common, adapterId: 'manual', runId: 'R1', startedAt: time, endedAt: time,
    result: 'passed', checkpoint: 'test', logRef: 'log-1' },
  Event: { ...common, projectId: 'demo', eventId: 'E1', timestamp: time,
    type: 'started', dataSchemaVersion: 1, payload: 'Test started' },
};
for (const [name, record] of Object.entries(records)) {
  test(name + ' validates a complete v1 record and rejects missing, extra and future fields', () => {
    assert.equal(validate(name, record).ok, true);
    for (const key of Object.keys(record)) {
      const copy = { ...record };
      delete copy[key];
      assert.equal(validate(name, copy).ok, false, key);
    }
    assert.equal(validate(name, { ...record, extra: 1 }).ok, false);
    assert.equal(validate(name, { ...record, schemaVersion: 2 }).error.code, 'UNSUPPORTED_VERSION');
  });
}

test('reject invalid shapes, prototype keys, malformed dates, unsafe scopes and self references', () => {
  for (const type of ['constructor', '__proto__', 'text', 'Unknown']) assert.equal(validate(type, {}).ok, false);
  for (const path of ['/', '/tmp/a', '../x', 'src/../x', 'a//b', 'a/', 'C:/test', 'x\\y', 'a\nb']) {
    assert.equal(validate('Scope', { ...records.Scope, path }).ok, false, path);
  }
  for (const patch of [{ dependencies: ['T1'] }, { scope: [] }, { revision: -1 },
    { scope: [records.Scope, records.Scope] }, { status: 'awaiting' }, { baseSha: 'abc' },
    { requirements: ['  '] }, { scope: [{ ...records.Scope, schemaVersion: 9 }] }]) {
    assert.equal(validate('Task', { ...task, ...patch }).ok, false);
  }
  for (const [type, patch] of [
    ['Event', { timestamp: '2026-02-30T00:00:00Z' }], ['Event', { dataSchemaVersion: 3 }],
    ['Execution', { endedAt: '2025-12-16T01:00:00Z' }], ['Evidence', { exitCode: 2 }],
    ['Dependency', { dependsOn: 'T1' }], ['Candidate', { sha: task.baseSha }],
  ]) assert.equal(validate(type, { ...records[type], ...patch }).ok, false);
});

test('schema only uses keywords and required properties supported by the runtime', async () => {
  const { readFileSync } = await import('node:fs');
  const schema = JSON.parse(readFileSync(new URL('../schemas/domain-v1.schema.json', import.meta.url)));
  function walk(rule) {
    for (const key of Object.keys(rule)) {
      assert.ok(['$ref', 'const', 'type', 'anyOf', 'enum', 'maxLength', 'pattern', 'minimum', 'maximum',
        'items', 'uniqueItems', 'minItems', 'maxItems', 'additionalProperties', 'required', 'properties'].includes(key), key);
    }
    if (rule.$ref) assert.ok(Object.hasOwn(schema.$defs, rule.$ref.split('/').at(-1)));
    if (rule.type === 'object') {
      assert.equal(rule.additionalProperties, false);
      assert.deepEqual(rule.required, Object.keys(rule.properties));
      Object.values(rule.properties).forEach(walk);
    }
    if (rule.items) walk(rule.items);
    if (rule.anyOf) rule.anyOf.forEach(walk);
  }
  Object.values(schema.$defs).forEach(walk);
  assert.deepEqual(schema.anyOf.map(r => r.$ref.split('/').at(-1)).sort(), Object.keys(records).sort());
});

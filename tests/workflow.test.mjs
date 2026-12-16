import test from 'node:test';
import assert from 'node:assert/strict';
import { transition, subjectHash } from '../src/domain/workflow.mjs';
import { project, task, candidate, approval, evidence, time } from './fixtures/records.mjs';

function step(current, next, facts) {
  const result = transition(project, current, next, facts);
  assert.equal(result.ok, true, JSON.stringify(result.error));
  return result.value;
}
const planned = step(task, 'PLANNED');
const plan = { ...approval, subjectHash: subjectHash(project, planned, 'plan').value };
const facts = { plan, dependenciesReady: true, scopeAvailable: true, workspaceReady: true,
  reviewPassed: true, candidate, currentBase: task.baseSha, handover: true };
const waiting = ['APPROVED', 'RESERVED', 'RUNNING', 'REVIEW', 'INTEGRATING', 'AWAITING_APPROVAL']
  .reduce((state, next) => step(state, next, facts), planned);
const integration = { ...approval, kind: 'integration', subjectHash: waiting.candidateHash };
const ready = { ...facts, integration };

test('manual lifecycle separates approvals through handover without mutating input', () => {
  assert.equal(task.status, 'DRAFT');
  const merged = step(waiting, 'MERGED', ready);
  assert.equal(transition(project, merged, 'DONE').ok, false);
  const done = step(merged, 'DONE', ready);
  assert.equal(done.status, 'DONE');
  for (const state of [done, merged, step(task, 'CANCELLED')]) {
    assert.equal(transition(project, state, 'CANCELLED').ok, false);
    assert.equal(transition(project, state, 'RUNNING', ready).ok, false);
  }
});

test('reject shortcuts and missing transition gates', () => {
  for (const [from, next, flag] of [
    ['PLANNED', 'APPROVED', 'plan'], ['APPROVED', 'RESERVED', 'scopeAvailable'],
    ['APPROVED', 'RESERVED', 'dependenciesReady'], ['RESERVED', 'RUNNING', 'workspaceReady'],
    ['REVIEW', 'INTEGRATING', 'reviewPassed'], ['INTEGRATING', 'AWAITING_APPROVAL', 'candidate'],
    ['RUNNING', 'MERGED'], ['REVIEW', 'DONE'], ['DRAFT', 'APPROVED'], ['DRAFT', 'UNKNOWN'],
  ]) assert.equal(transition(project, { ...planned, status: from }, next, { ...ready, [flag]: false }).ok, false);
});

test('pause, blocked recovery, replanning, cancellation and review returns', () => {
  const running = { ...planned, status: 'RUNNING' };
  for (const status of ['PAUSED', 'BLOCKED']) {
    const stopped = step(running, status);
    step(stopped, 'APPROVED', facts);
    const revised = step(stopped, 'PLANNED');
    assert.equal(transition(project, revised, 'APPROVED', facts).ok, false);
  }
  step(step(planned, 'APPROVED', facts), 'BLOCKED');
  step(planned, 'DRAFT');
  step(waiting, 'CANCELLED');
  step(step({ ...planned, status: 'INTEGRATING' }, 'REVIEW', facts), 'RUNNING', facts);
});

test('approval hash is stable for reordered keys and sensitive to policy, task and scope', () => {
  const reversed = Object.fromEntries(Object.entries(planned).reverse());
  assert.equal(subjectHash(project, reversed, 'plan').value, plan.subjectHash);
  for (const update of [{ title: 'new' }, { baseSha: 'f'.repeat(40) }, { dependencies: [] },
    { scope: [{ ...task.scope[0], path: 'other' }] }, { requirements: ['different'] }]) {
    assert.equal(transition(project, { ...planned, ...update }, 'APPROVED', facts).ok, false);
  }
  assert.equal(transition({ ...project, policy: [] }, planned, 'APPROVED', facts).ok, false);
  assert.equal(transition({ ...project, id: 'other' }, planned, 'APPROVED', facts).ok, false);
});

test('wrong, revoked, missing and stale approvals cannot merge', () => {
  for (const change of [
    { plan: integration }, { integration: plan }, { integration: null }, { currentBase: 'c'.repeat(40) },
    { integration: { ...integration, revokedAt: time } }, { plan: { ...plan, revokedAt: time } },
    { integration: { ...integration, taskId: 'T2' } },
  ]) assert.equal(transition(project, waiting, 'MERGED', { ...ready, ...change }).ok, false);
  const repeated = ['REVIEW', 'INTEGRATING', 'AWAITING_APPROVAL']
    .reduce((state, next) => step(state, next, facts), waiting);
  assert.notEqual(repeated.candidateHash, waiting.candidateHash);
  assert.equal(transition(project, repeated, 'MERGED', ready).ok, false);
});

test('changed candidate, base, skipped, failed or unrelated evidence invalidates final approval', () => {
  const sha = 'd'.repeat(40);
  for (const alternative of [
    { ...candidate, sha, evidence: [{ ...evidence, testedSha: sha }] },
    { ...candidate, baseSha: sha }, { ...candidate, evidence: [] },
    ...[{ logRef: 'new' }, { taskId: 'T2' }, { outcome: 'skipped' }, { outcome: 'failed', exitCode: 1 }]
      .map(update => ({ ...candidate, evidence: [{ ...evidence, ...update }] })),
  ]) assert.equal(transition(project, waiting, 'MERGED', { ...ready, candidate: alternative }).ok, false);
});

test('withdraw a candidate even after policy change or revocation, then require fresh approval', () => {
  const changed = { ...project, policy: ['new'] };
  const withdrawn = transition(changed, waiting, 'REVIEW', { plan: { ...plan, revokedAt: time } });
  assert.equal(withdrawn.ok, true);
  assert.equal(withdrawn.value.candidateHash, null);
  assert.equal(withdrawn.value.attempt, waiting.attempt + 1);
  assert.equal(transition(changed, withdrawn.value, 'INTEGRATING', ready).error.code, 'PLAN_APPROVAL_REQUIRED');
  step({ ...task, revision: Number.MAX_SAFE_INTEGER }, 'CANCELLED');
});

test('task snapshots do not share scope and final transitions require a current review', () => {
  const draft = structuredClone(task);
  const result = step(draft, 'PLANNED');
  result.scope[0].path = 'other';
  assert.equal(draft.scope[0].path, 'src/save');
  for (const reviewPassed of [false, undefined]) {
    const withdrawn = { ...ready, reviewPassed };
    assert.equal(transition(project, waiting, 'MERGED', withdrawn).error.code, 'REVIEW_REQUIRED');
    const integrating = { ...planned, status: 'INTEGRATING' };
    assert.equal(transition(project, integrating, 'AWAITING_APPROVAL', withdrawn).error.code, 'REVIEW_REQUIRED');
  }
});

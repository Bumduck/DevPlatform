import { createHash } from 'node:crypto';
import { canonical, failure, success, validate } from './contracts.mjs';

const edges = {
  DRAFT: ['PLANNED'],
  PLANNED: ['APPROVED', 'DRAFT'],
  APPROVED: ['RESERVED', 'BLOCKED'],
  RESERVED: ['RUNNING'],
  RUNNING: ['PAUSED', 'BLOCKED', 'REVIEW'],
  PAUSED: ['PLANNED', 'APPROVED'],
  BLOCKED: ['PLANNED', 'APPROVED'],
  REVIEW: ['INTEGRATING', 'RUNNING'],
  INTEGRATING: ['AWAITING_APPROVAL', 'REVIEW'],
  AWAITING_APPROVAL: ['MERGED', 'REVIEW'],
  MERGED: ['DONE'],
  DONE: [],
  CANCELLED: [],
};

function checkPair(project, task) {
  const p = validate('Project', project);
  if (!p.ok) return p;
  const t = validate('Task', task);
  if (!t.ok) return t;
  return project.id === task.projectId ? null : failure('PROJECT_MISMATCH', '$.projectId');
}

/** Compute a subject for an externally supplied human decision. Never grants approval. */
export function subjectHash(project, task, kind, candidate) {
  const error = checkPair(project, task);
  if (error) return error;
  const { status, candidateHash, attempt, ...plan } = task;
  const subject = { kind, project, plan };
  if (kind === 'integration') {
    const checked = validate('Candidate', candidate);
    if (!checked.ok) return checked;
    if (candidate.baseSha !== task.baseSha || candidate.evidence.some(e =>
      e.taskId !== task.id || e.outcome !== 'passed')) {
      return failure('UNVERIFIED_CANDIDATE', '$.candidate');
    }
    subject.attempt = attempt;
    subject.candidate = candidate;
  } else if (kind !== 'plan') {
    return failure('UNKNOWN_APPROVAL', '$.kind');
  }
  return success(createHash('sha256').update(canonical(subject)).digest('hex'));
}

function approved(record, kind, task, hash) {
  return validate('Approval', record).ok && record.taskId === task.id && record.kind === kind &&
    record.revokedAt === null && record.subjectHash === hash;
}

/**
 * Apply one transition to a trusted current task, returning a new value.
 * Gate facts come from the caller. No Git, scheduling, authentication or storage.
 */
export function transition(project, task, next, facts = {}) {
  const error = checkPair(project, task);
  if (error) return error;
  const from = task.status;
  const cancel = next === 'CANCELLED' && !['MERGED', 'DONE', 'CANCELLED'].includes(from);
  if (!cancel && !edges[from].includes(next)) return failure('INVALID_TRANSITION', '$.status');
  const move = (changes = {}) => validate('Task', { ...structuredClone(task), status: next, ...changes });
  if (cancel) return move({ candidateHash: null });
  // Withdrawal must remain possible even when the previous approval is no longer valid.
  if (next === 'REVIEW' && from === 'AWAITING_APPROVAL') {
    return move({ candidateHash: null, attempt: task.attempt + 1 });
  }
  if (next === 'REVIEW' && from === 'INTEGRATING') return move();
  if (next === 'DRAFT' || next === 'PLANNED') {
    return move({ revision: task.revision + 1, candidateHash: null });
  }
  if (!facts || typeof facts !== 'object') return failure('INVALID_DATA', '$.facts');
  if (next === 'DONE') return facts.handover === true ? move() : failure('HANDOVER_REQUIRED', '$.handover');
  if (['PAUSED', 'BLOCKED'].includes(next)) return move();

  const plan = subjectHash(project, task, 'plan');
  if (!plan.ok || !approved(facts.plan, 'plan', task, plan.value)) {
    return failure('PLAN_APPROVAL_REQUIRED', '$.plan');
  }
  if (next === 'RESERVED' && (facts.dependenciesReady !== true || facts.scopeAvailable !== true)) {
    return failure('RESERVATION_BLOCKED', '$.scope');
  }
  if (from === 'RESERVED' && facts.workspaceReady !== true) return failure('WORKSPACE_REQUIRED', '$.workspace');
  if (['INTEGRATING', 'AWAITING_APPROVAL', 'MERGED'].includes(next) && facts.reviewPassed !== true) {
    return failure('REVIEW_REQUIRED', '$.review');
  }
  if (next === 'AWAITING_APPROVAL' || next === 'MERGED') {
    const final = subjectHash(project, task, 'integration', facts.candidate);
    if (!final.ok) return final;
    if (facts.currentBase !== task.baseSha) return failure('BASE_CHANGED', '$.currentBase');
    if (next === 'AWAITING_APPROVAL') return move({ candidateHash: final.value });
    if (task.candidateHash !== final.value) return failure('CANDIDATE_CHANGED', '$.candidate');
    if (!approved(facts.integration, 'integration', task, final.value)) {
      return failure('FINAL_APPROVAL_REQUIRED', '$.integration');
    }
  }
  return move();
}

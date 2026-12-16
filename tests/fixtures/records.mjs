export const project = {
  schemaVersion: 1, id: 'demo', name: 'Demo', canonicalRepoPath: '/demo',
  profile: 'game', baseRef: 'main', policy: ['Protect user changes'],
};
export const task = {
  schemaVersion: 1, id: 'T1', projectId: 'demo', title: 'Save', status: 'DRAFT',
  requirements: ['Load old saves'], dependencies: ['T0'],
  scope: [{ schemaVersion: 1, kind: 'directory', path: 'src/save' }],
  baseSha: 'a'.repeat(40), branch: 'feature/save', worktree: 'demo-save',
  executionMode: 'manual', adapterId: 'manual', revision: 0, attempt: 0, candidateHash: null,
};
export const evidence = {
  schemaVersion: 1, taskId: task.id, testedSha: 'b'.repeat(40), command: 'node --test',
  exitCode: 0, duration: 10, environment: 'Linux', logRef: 'log-1', outcome: 'passed',
};
export const candidate = {
  schemaVersion: 1, baseSha: task.baseSha, sha: evidence.testedSha, evidence: [evidence],
};
export const time = '2026-12-16T01:00:00Z';
export const approval = {
  schemaVersion: 1, taskId: task.id, kind: 'plan', actor: 'owner', approvedAt: time,
  revokedAt: null, subjectHash: 'c'.repeat(64),
};

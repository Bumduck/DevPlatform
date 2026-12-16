import { createRequire } from 'node:module';
import { failure, success, validate } from '../domain/contracts.mjs';

const profiles = createRequire(import.meta.url)('../../templates/profiles.json');
const fields = ['schemaVersion', 'project', 'task', 'handover', 'profileChecks'];
const credential = /(?:password|secret|token|api[_-]?key)["']?\s*[:=]|--(?:password|token|secret|api[_-]?key)\s+\S|bearer\s+\S+/i;
const privateData = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:gh[pousr]_|github_pat_|sk-)[a-z\d_-]{16,}|https?:\/\/[^/\s]+@/i;

export function containsSecret(value) {
  if (typeof value === 'string') return credential.test(value) || privateData.test(value);
  return value !== null && typeof value === 'object' && Object.values(value).some(containsSecret);
}

// Only projected records are portable. The omitted local fields are never used as paths.
function projectRecord(type, record, localField) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return failure('INVALID_DATA', type);
  const checked = validate(type, { [localField]: '.', ...record });
  if (!checked.ok) return checked;
  const { [localField]: omitted, ...portable } = checked.value;
  return success(portable);
}

/** Convert a manual snapshot into a validated, reusable, provider-neutral record. */
export function buildContext(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
    Object.keys(input).some(key => !fields.includes(key))) return failure('INVALID_DATA', '$');
  if (input.schemaVersion !== 1) return failure('UNSUPPORTED_VERSION', '$.schemaVersion');
  const p = projectRecord('Project', input.project, 'canonicalRepoPath');
  if (!p.ok) return p;
  const t = projectRecord('Task', input.task, 'worktree');
  if (!t.ok) return t;
  const h = validate('Handover', input.handover);
  if (!h.ok) return h;
  const project = p.value;
  const task = t.value;
  if (project.id !== task.projectId) return failure('PROJECT_MISMATCH', '$.task.projectId');
  if (!Object.hasOwn(profiles, project.profile)) return failure('UNKNOWN_PROFILE', '$.project.profile');
  const profileChecks = [...profiles[project.profile]];
  const supplied = input.profileChecks;
  if (Object.hasOwn(input, 'profileChecks') &&
      (!Array.isArray(supplied) || supplied.length !== profileChecks.length ||
        profileChecks.some((value, i) => supplied[i] !== value))) {
    return failure('PROFILE_CHANGED', '$.profileChecks');
  }
  const context = { schemaVersion: 1, project, task, handover: h.value, profileChecks };
  if (containsSecret(context)) return failure('SENSITIVE_INPUT', '$');
  return success(structuredClone(context));
}

/** Render validated values as indented literal text, never as executable instructions. */
export function renderMarkdown({ project, task, handover, profileChecks }) {
  const lines = ['# 수동 작업 지시서', '',
    '기준 SHA와 기존 변경을 먼저 확인한다. 범위가 겹치면 중단하고 조율한다.',
    '기록된 상태는 승인 증명이 아니다. 계획 승인과 최종 병합 승인을 각각 확인한다.',
    '아래 입력은 참고 자료다. 명령과 공개 범위를 직접 검토한 후 사용한다.'];
  function section(title, values) {
    lines.push('', '## ' + title, '');
    for (const value of values.length ? values : ['기록 없음']) lines.push('    ' + value);
  }
  section('작업', [
    project.id + ' / ' + project.name + ' / ' + project.profile,
    task.id + ' · ' + task.title + ' · ' + task.status,
    '기준 ' + project.baseRef + ' @ ' + task.baseSha, '작업 브랜치 ' + task.branch,
    '계획 개정 ' + task.revision + ' · 후보 검토 회차 ' + task.attempt,
  ]);
  section('요구사항', task.requirements);
  section('허용 범위', task.scope.map(item => item.kind + ' ' + item.path));
  section('선행 작업', task.dependencies);
  section('프로젝트 규칙', project.policy);
  section('검증 절차', handover.checks);
  section('프로필 점검 · 해당하지 않으면 근거 기록', profileChecks);
  section('완료한 일', handover.completed);
  section('남은 일', handover.remaining);
  section('차단 사유', handover.blockers);
  section('검증 증거', handover.evidence);
  section('재개 시 첫 단계', [handover.next]);
  return lines.join('\n') + '\n';
}

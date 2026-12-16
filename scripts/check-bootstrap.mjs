import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
export const requiredFiles = [
  'README.md','AGENTS.md','REQUIREMENTS.md','ARCHITECTURE.md','ROADMAP.md',
  'TODO.md','CURRENT_STATUS.md','CHANGELOG.md','START_CODEX.md',
  'docs/standards/DEVELOPMENT.md','docs/workflows/DEVELOPMENT_FLOW.md',
  'docs/workflows/CONCURRENCY.md','docs/workflows/AI_ADAPTERS.md',
  'docs/testing/QUALITY.md','docs/development/DP-001.md',
  'docs/development/LOCAL_CLOUD.md','docs/decisions/DECISIONS.md',
  'docs/handover/HANDOVER.md','templates/game/PROFILE.md','templates/game-engine/PROFILE.md',
  ...['plan-task','implement-task','review-task','verify-task','handover-task','integrate-task']
    .map(name => `.agents/skills/${name}/SKILL.md`),
];
export function checkFiles(base = root) {
  return requiredFiles.filter(path => !existsSync(resolve(base, path)) ||
    !readFileSync(resolve(base, path), 'utf8').trim());
}
export function checkRequirementIds(base = root) {
  const content = readFileSync(resolve(base, 'REQUIREMENTS.md'), 'utf8');
  const ids = [...content.matchAll(/^\| (REQ-\d{3}) \|/gm)].map(match => match[1]);
  return ids.length === 30 && ids.every((id, i) => id === `REQ-${String(i+1).padStart(3,'0')}`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const missing = checkFiles();
  const git = spawnSync('git', ['--version'], {encoding:'utf8', timeout:5000, windowsHide:true});
  const errors = [...missing.map(path => `Missing or empty: ${path}`)];
  if (Number(process.versions.node.split('.')[0]) < 22) errors.push('Node.js >=22 required');
  if (git.status !== 0) errors.push('Git unavailable');
  if (!missing.includes('REQUIREMENTS.md') && !checkRequirementIds()) errors.push('Requirement IDs invalid');
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
  else console.log(`Bootstrap check passed: ${requiredFiles.length} required files; 30 requirements; Node ${process.versions.node}; ${git.stdout.trim()}. Product features are not verified.`);
}

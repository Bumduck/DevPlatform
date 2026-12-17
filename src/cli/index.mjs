import { local, localHelp } from './local.mjs';
import { exportContext } from './export.mjs';
import { createRequire } from 'node:module';
import { doctor } from '../application/doctor.mjs';
import { localRuntime } from '../adapters/local-runtime.mjs';

const help = `DevPlatform
Usage: npm run dev -- <command>

  help      Show this help
  version   Print the DevPlatform package version
  doctor    Check Node.js (>=22) and Git
  export    Create a task brief: export <input.json> [markdown|json] [new-file]
${localHelp}`;

function printDiagnosis() {
  const { ok, nodeVersion, nodeSupported, git } = doctor(localRuntime);
  const nodeLine = nodeSupported ? `Node.js ${nodeVersion}` : `Node.js ${nodeVersion} (requires >=22)`;
  let gitLine = 'Git version check failed.';
  if (git.status === 'missing') gitLine = 'Git not found. Install Git and check PATH.';
  if (git.status === 'ok') gitLine = `Git ${git.version}`;

  const report = `${nodeLine}\n${gitLine}`;
  if (ok) console.log(report);
  else console.error(report);
  return ok ? 0 : 1;
}

/** @param {string[]} args */
function main(args) {
  const [command = 'help'] = args;
  if (['project', 'task', 'git', 'worktree'].includes(command)) return local(args);
  if (command === 'export') return exportContext(args.slice(1));
  if (args.length > 1) {
    console.error('Unexpected arguments. Run help for usage.');
    return 2;
  }
  switch (command) {
    case 'help':
      console.log(help);
      return 0;
    case 'version':
      console.log(createRequire(import.meta.url)('../../package.json').version);
      return 0;
    case 'doctor':
      return printDiagnosis();
    default:
      console.error('Unknown command. Run help for usage.');
      return 2;
  }
}

process.exitCode = main(process.argv.slice(2));

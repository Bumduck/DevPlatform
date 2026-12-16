import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { buildContext, renderMarkdown } from '../application/context.mjs';

const limit = 1024 * 1024;

function fail(code) {
  console.error('Export failed: ' + code);
  return 1;
}

/** @param {string[]} args Local input, format and optional new output file. */
export function exportContext(args) {
  const [file, format = 'markdown', output] = args;
  if (!file || args.length > 3 || !['markdown', 'json'].includes(format) || output === '') {
    console.error('Usage: export <input.json> [markdown|json] [new-file]');
    return 2;
  }
  let input;
  try {
    const stat = statSync(file);
    if (!stat.isFile() || stat.size > limit) return fail('INVALID_INPUT_FILE');
    input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file)));
  } catch {
    return fail('UNREADABLE_JSON');
  }
  const result = buildContext(input);
  if (!result.ok) return fail(result.error.code);
  const text = format === 'json' ? JSON.stringify(result.value, null, 2) + '\n' : renderMarkdown(result.value);
  if (Buffer.byteLength(text) > limit) return fail('OUTPUT_TOO_LARGE');
  if (!output) {
    process.stdout.write(text);
    return 0;
  }
  try {
    writeFileSync(output, text, { flag: 'wx', mode: 0o600 });
    return 0;
  } catch (error) {
    return fail(error.code === 'EEXIST' ? 'ALREADY_EXISTS' : 'WRITE_FAILED');
  }
}

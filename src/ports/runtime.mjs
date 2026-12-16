/**
 * @typedef {{status: 'ok', version: string} | {status: 'missing' | 'failed'}} GitCheck
 * @typedef {object} Runtime
 * @property {string} nodeVersion
 * @property {() => GitCheck} checkGit Read-only probe. No raw process output.
 */
export {};

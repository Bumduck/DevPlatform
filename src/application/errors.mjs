/** Public errors contain only developer-defined codes, never raw paths or subprocess output. */
export class LocalError extends Error {}
export function ensure(condition, code = 'INVALID_STATE') {
  if (!condition) throw new LocalError(code);
}
export function unwrap(result) {
  if (!result.ok) throw new LocalError(result.error.code);
  return result.value;
}

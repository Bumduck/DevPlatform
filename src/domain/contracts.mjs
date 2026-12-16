import { createRequire } from 'node:module';

// Node 22.0 supports JSON via createRequire without import-attribute warnings.
const { $defs: definitions } = createRequire(import.meta.url)('../../schemas/domain-v1.schema.json');

/** Domain functions return either {ok:true,value} or {ok:false,error:{code,path}}. */
export const success = value => ({ ok: true, value });
export const failure = (code, path) => ({ ok: false, error: { code, path } });

/** Stable ordering for validated JSON values. Array order is significant. */
export function canonical(value) {
  return JSON.stringify(value, (_, item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]));
  });
}

function validTime(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) &&
    date.toISOString() === value.replace(/(\d\d:\d\d:\d\d)Z$/, '$1.000Z');
}

function semanticError(type, data) {
  switch (type) {
    case 'time': return !validTime(data);
    case 'Dependency': return data.taskId === data.dependsOn;
    case 'Task':
      return data.dependencies.includes(data.id) ||
        (['AWAITING_APPROVAL', 'MERGED', 'DONE'].includes(data.status) !== (data.candidateHash !== null));
    case 'Execution': return Date.parse(data.endedAt) < Date.parse(data.startedAt);
    case 'Approval': return data.revokedAt !== null && Date.parse(data.revokedAt) < Date.parse(data.approvedAt);
    case 'Evidence':
      return (data.outcome === 'passed' && data.exitCode !== 0) ||
        (data.outcome === 'failed' && data.exitCode === 0);
    case 'Candidate':
      return data.evidence.some(e => e.testedSha !== data.sha || e.taskId !== data.evidence[0].taskId);
    default: return false;
  }
}

// Only the vocabulary used by domain-v1.schema.json is supported.
function check(rule, value, path) {
  const invalid = () => failure('INVALID_DATA', path);
  if (rule.$ref) {
    const name = rule.$ref.slice('#/$defs/'.length);
    return check(definitions[name], value, path) ||
      (semanticError(name, value) ? invalid() : null);
  }
  if (rule.anyOf) return rule.anyOf.some(r => !check(r, value, path)) ? null : invalid();
  if (Object.hasOwn(rule, 'const')) {
    return value === rule.const ? null : failure('UNSUPPORTED_VERSION', path);
  }
  switch (rule.type) {
    case 'null': return value === null ? null : invalid();
    case 'integer':
      return Number.isSafeInteger(value) && value >= rule.minimum && value <= rule.maximum ? null : invalid();
    case 'string':
      if (typeof value !== 'string' || !value.trim() || /[\p{Cc}\p{Cs}\u2028\u2029]/u.test(value)) return invalid();
      if (rule.enum && !rule.enum.includes(value)) return invalid();
      if ([...value].length > rule.maxLength || (rule.pattern && !new RegExp(rule.pattern).test(value))) return invalid();
      return null;
    case 'object':
      if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
      if (Object.keys(value).some(key => !Object.hasOwn(rule.properties, key))) return invalid();
      for (const key of rule.required) {
        const field = path + '.' + key;
        if (!Object.hasOwn(value, key)) return failure('MISSING_FIELD', field);
        const error = check(rule.properties[key], value[key], field);
        if (error) return error;
      }
      return null;
    case 'array': {
      if (!Array.isArray(value) || value.length < rule.minItems || value.length > rule.maxItems) return invalid();
      const seen = new Set();
      for (let i = 0; i < value.length; i++) {
        const error = check(rule.items, value[i], path + '[' + i + ']');
        if (error) return error;
        const key = canonical(value[i]);
        if (rule.uniqueItems && seen.has(key)) return invalid();
        seen.add(key);
      }
      return null;
    }
    default: return failure('UNKNOWN_CONTRACT', path);
  }
}

/** Validate a JSON value against a named v1 record, including domain invariants. */
export function validate(type, value) {
  if (typeof type !== 'string' || !Object.hasOwn(definitions, type) || definitions[type].type !== 'object') {
    return failure('UNKNOWN_CONTRACT', '$');
  }
  return check({ $ref: '#/$defs/' + type }, value, '$') || success(value);
}

import type z from 'zod';

const EXPECTED_TYPE_NAMES: Record<string, string> = {
  string: 'a string',
  number: 'a number',
  boolean: 'a boolean',
  array: 'an array',
  object: 'an object',
  // `z.record()` reports itself as a record; in JSON it is an object.
  record: 'an object',
};

/**
 * A zod error map that replaces zod's default wording for the issues users
 * hit most — a missing property, a value of the wrong type, an unknown key —
 * with plain English that names the key. Returns `undefined` for every other
 * issue, so zod (or the schema's own message) words it.
 */
export function getFriendlyIssueMessage(
  issue: z.core.$ZodRawIssue,
): string | undefined {
  if (issue.code === 'invalid_type') {
    const hasPath = issue.path !== undefined && issue.path.length > 0;

    if (hasPath && (issue.input === undefined || issue.input === null)) {
      return 'Property is required';
    }

    const expected =
      EXPECTED_TYPE_NAMES[issue.expected] ?? `of type ${issue.expected}`;
    const received = describeValue(issue.input);

    return hasPath
      ? `"${formatKey(issue.path ?? [])}" must be ${expected}, not ${received}`
      : `Must be ${expected}, not ${received}`;
  }

  if (issue.code === 'unrecognized_keys') {
    const keys = issue.keys.map((key) => `"${key}"`).join(', ');

    return issue.keys.length === 1
      ? `Unknown key ${keys}`
      : `Unknown keys ${keys}`;
  }

  // zod words a rejected record key as "Invalid key in record" and keeps the
  // key schema's own message one level down.
  if (issue.code === 'invalid_key') {
    return issue.issues[0]?.message;
  }

  return undefined;
}

/**
 * The last named key of the path, followed by any array indices after it:
 * `["releaseFlows", "main", "include", 0]` becomes `include[0]`.
 */
function formatKey(path: PropertyKey[]): string {
  let key = '';

  for (let i = path.length - 1; i >= 0; i--) {
    const segment = path[i];

    if (typeof segment === 'number') {
      key = `[${String(segment)}]${key}`;
      continue;
    }

    return `${String(segment)}${key}`;
  }

  return key;
}

function describeValue(value: unknown): string {
  if (value === null) {
    return 'null';
  }

  if (Array.isArray(value)) {
    return 'an array';
  }

  const type = typeof value;

  return EXPECTED_TYPE_NAMES[type] ?? type;
}

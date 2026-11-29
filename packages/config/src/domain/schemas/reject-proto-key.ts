import z from 'zod';

/**
 * `recordSchema`, except that a value with an own `__proto__` key (what
 * `JSON.parse` gives for a `"__proto__"` property) fails with `message` at
 * that key, and nothing else in the value is checked. The generated JSON
 * Schema is that of `recordSchema`.
 */
export function rejectProtoKey<Schema extends z.ZodType>(
  message: string,
  recordSchema: Schema,
) {
  return z.preprocess((value, ctx) => {
    if (
      typeof value === 'object' &&
      value !== null &&
      Object.hasOwn(value, '__proto__')
    ) {
      ctx.addIssue({ code: 'custom', path: ['__proto__'], message });
    }

    return value;
  }, recordSchema);
}

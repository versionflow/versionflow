/**
 * Sanitize free text into something usable as a config object key
 */
export function transformObjectKeyUserInput(value: string): string {
  return value.replace(/\s/g, '-').replace(/[^a-zA-Z0-9_.-]/g, '');
}

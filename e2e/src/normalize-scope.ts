/** Replaces every generated package scope in `text` with `@vf-<scope>`. */
export function normalizeScope(text: string): string {
  return text.replace(/@vf-[0-9a-f]{8}/g, '@vf-<scope>');
}

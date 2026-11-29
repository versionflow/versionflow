export type OpenInTarget = 'claude' | 'chatgpt' | 'cursor';

/** Conservative cap: long query strings break in browsers, proxies and apps. */
export const OPEN_IN_MAX_URL_LENGTH = 2000;

const FORMATS: Record<OpenInTarget, { base: string; param: string }> = {
  claude: { base: 'https://claude.ai/new', param: 'q' },
  chatgpt: { base: 'https://chatgpt.com/', param: 'q' },
  cursor: { base: 'https://cursor.com/link/prompt', param: 'text' },
};

export function buildOpenInUrl(
  target: OpenInTarget,
  prompt: string,
): string | null {
  const { base, param } = FORMATS[target];
  const url = `${base}?${param}=${encodeURIComponent(prompt)}`;
  return url.length > OPEN_IN_MAX_URL_LENGTH ? null : url;
}

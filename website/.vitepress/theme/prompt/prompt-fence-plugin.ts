import type { MarkdownRenderer } from 'vitepress';

const DEFAULT_PROMPT_ACTIONS = ['claude', 'cursor', 'chatgpt'];
const KNOWN_ACTIONS = new Set(DEFAULT_PROMPT_ACTIONS);

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function parseAttrs(info: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const match of info.matchAll(/(\w+)="([^"]*)"/g)) {
    attrs[match[1] ?? ''] = match[2] ?? '';
  }
  return attrs;
}

/** Turns a ```prompt fence into a <PromptBlock> carrying the exact fence body. */
export function promptFencePlugin(md: MarkdownRenderer): void {
  const original = md.renderer.rules.fence;
  md.renderer.rules.fence = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    if (!token || !/^prompt(\s|$)/.test(token.info.trim())) {
      return original
        ? original(tokens, idx, options, env, self)
        : self.renderToken(tokens, idx, options);
    }
    const attrs = parseAttrs(token.info);
    const actions = (attrs['actions'] ?? DEFAULT_PROMPT_ACTIONS.join(','))
      .split(',')
      .map((a) => a.trim())
      .filter((a) => KNOWN_ACTIONS.has(a));
    const text = token.content.replace(/\r?\n$/, '');
    const actionsList = actions.map((a) => `'${a}'`).join(',');
    return `<PromptBlock title="${escapeAttr(attrs['title'] ?? 'Prompt')}" :actions="[${actionsList}]" text-encoded="${encodeURIComponent(text)}" />\n`;
  };
}

import { describe, expect, it } from 'vitest';
import {
  buildOpenInUrl,
  OPEN_IN_MAX_URL_LENGTH,
  type OpenInTarget,
} from '../.vitepress/theme/prompt/open-in-url';

const TARGETS: OpenInTarget[] = ['claude', 'chatgpt', 'cursor'];

describe('buildOpenInUrl', () => {
  it('builds the Claude URL', () => {
    expect(buildOpenInUrl('claude', 'Set up VersionFlow')).toBe(
      'https://claude.ai/new?q=Set%20up%20VersionFlow',
    );
  });

  it.each(TARGETS)('round-trips special characters for %s', (target) => {
    const prompt = '<Array<T>> `code` ${x} & ?';
    const url = buildOpenInUrl(target, prompt);
    expect(url).not.toBeNull();
    const value = new URL(url ?? '').searchParams.get(
      target === 'cursor' ? 'text' : 'q',
    );
    expect(value).toBe(prompt);
    expect(decodeURIComponent((url ?? '').split('=')[1] ?? '')).toBe(prompt);
  });

  it.each(TARGETS)(
    'returns null for a 3000-character prompt (%s)',
    (target) => {
      expect(buildOpenInUrl(target, 'a'.repeat(3000))).toBeNull();
    },
  );

  it.each(TARGETS)('accepts a URL of exactly the limit (%s)', (target) => {
    const base = buildOpenInUrl(target, '')?.length ?? 0;
    const url = buildOpenInUrl(
      target,
      'a'.repeat(OPEN_IN_MAX_URL_LENGTH - base),
    );
    expect(url?.length).toBe(OPEN_IN_MAX_URL_LENGTH);
    expect(
      buildOpenInUrl(target, 'a'.repeat(OPEN_IN_MAX_URL_LENGTH - base + 1)),
    ).toBeNull();
  });
});

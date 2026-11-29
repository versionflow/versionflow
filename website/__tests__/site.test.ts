import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('pageUrl', () => {
  it('builds the absolute URL for a site path', async () => {
    const { pageUrl } = await import('../.vitepress/site');
    expect(pageUrl('/reference/config')).toBe(
      'https://versionflow.github.io/versionflow/reference/config',
    );
  });

  it('maps the root path to the base URL', async () => {
    const { pageUrl } = await import('../.vitepress/site');
    expect(pageUrl('/')).toBe('https://versionflow.github.io/versionflow/');
  });

  it('honours VERSIONFLOW_DOCS_ORIGIN', async () => {
    vi.stubEnv('VERSIONFLOW_DOCS_ORIGIN', 'http://localhost:4173');
    vi.resetModules();
    const { pageUrl } = await import('../.vitepress/site');
    expect(pageUrl('/')).toBe('http://localhost:4173/versionflow/');
  });
});

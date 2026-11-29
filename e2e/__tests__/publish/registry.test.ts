import { describe, expect, it } from 'vitest';

import { registryUrl } from '../../src/registry/registry-url.js';

describe('the e2e registry', () => {
  it('is running and answers a ping', async () => {
    const response = await fetch(new URL('/-/ping', registryUrl()));

    expect(response.ok).toBe(true);
  });

  it('reports a made-up package as absent rather than proxying upstream', async () => {
    const response = await fetch(
      new URL('/@vf-nonexistent%2fnothing', registryUrl()),
    );

    expect(response.status).toBe(404);
  });

  it('does not proxy a real, published package upstream', async () => {
    const response = await fetch(new URL('/semver', registryUrl()));

    expect(response.status).toBe(404);
  });
});

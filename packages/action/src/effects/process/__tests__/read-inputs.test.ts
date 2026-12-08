import { afterEach, describe, expect, it, vi } from 'vitest';
import { readInputs } from '../read-inputs.js';

describe('readInputs', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('reads a hyphenated input from its INPUT_ variable, trimmed', () => {
    vi.stubEnv('INPUT_BASE_BRANCH', ' main ');

    expect(readInputs(['base-branch'])).toEqual({ 'base-branch': 'main' });
  });

  it('gives an empty string for an unset input', () => {
    vi.stubEnv('INPUT_TITLE', undefined);

    expect(readInputs(['title'])).toEqual({ title: '' });
  });
});

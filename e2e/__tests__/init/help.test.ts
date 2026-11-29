import { describe, expect, it } from 'vitest';

import { createRepo } from '@versionflow/test-fixtures/repo';

describe('init --help', () => {
  it('lists the global options between the options and the examples', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      branch: 'main',
    });

    const result = await repo.run(['init', '--help']);

    expect(result.exitCode).toBe(0);

    const options = result.stdout.indexOf('Options:');
    const globalOptions = result.stdout.indexOf('Global Options:');
    const examples = result.stdout.indexOf('Examples:');

    expect(options).toBeGreaterThan(-1);
    expect(globalOptions).toBeGreaterThan(options);
    expect(examples).toBeGreaterThan(globalOptions);
    expect(result.stdout.slice(globalOptions, examples)).toContain(
      '--no-interactive',
    );
  });
});

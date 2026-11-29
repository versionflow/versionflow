import { describe, expect, it } from 'vitest';

import { createPublishRepo } from '../../../src/publish-repo.js';
import { pathExists } from '../../../src/path-exists.js';
import { publishedVersions } from '../../../src/registry/published-versions.js';
import path from 'node:path';

function createWidgetRepo() {
  return createPublishRepo({
    packages: { widget: { version: '1.0.0' } },
    flows: {
      stable: { type: 'stable', include: ['widget'], releaseBranch: 'main' },
    },
    branch: 'main',
  });
}

// The CLI runs as a subprocess with no TTY, so it can never prompt here.
describe('publish — not running interactively', () => {
  it('fails fast without --yes, publishing nothing and writing no report', async () => {
    const repo = await createWidgetRepo();

    const result = await repo.run(['publish', '--report-file', 'report.json']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(
      '--yes is required when not running interactively',
    );
    expect(result.stdout).not.toContain('To publish');
    expect(await publishedVersions(repo.packageName('widget'))).toEqual([]);
    expect(await pathExists(path.join(repo.dir, 'report.json'))).toBe(false);
  });

  it('runs a dry run without --yes', async () => {
    const repo = await createWidgetRepo();

    const result = await repo.run(['publish', '--dry-run']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Dry run: no packages were published.');
  });
});

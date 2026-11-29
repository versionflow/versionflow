import { describe, expect, it } from 'vitest';

import { failPublishOf } from '../../../src/fail-publish-of.js';
import { normalizePublishResult } from '../../../src/normalize-publish-result.js';
import { createPublishRepo } from '../../../src/publish-repo.js';

// The CLI's own lines of a publish that reaches the package manager, in order:
// the plan summary, the results (published, failed, skipped) and the git tags.
// `normalizePublishResult` replaces the package manager's own lines.
describe('publish — output', () => {
  it('publish --yes: ui publishes, lib fails, app is skipped, tool is private', async () => {
    const repo = await createPublishRepo({
      packages: {
        ui: { version: '1.0.0' },
        lib: { version: '1.0.0' },
        app: { version: '1.0.0', deps: { lib: '^1.0.0' } },
        tool: { version: '1.0.0', private: true },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['ui', 'lib', 'app', 'tool'],
          releaseBranch: 'main',
        },
      },
      branch: 'main',
    });
    await failPublishOf(repo, 'lib');

    const result = await repo.run(['publish', '--yes']);

    expect(normalizePublishResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "",
        "stdout": "Registry: <registry>/

      stable
        To publish
          @vf-<scope>/ui  1.0.0  (latest)
          @vf-<scope>/lib  1.0.0  (latest)
          @vf-<scope>/app  1.0.0  (latest)

      <package manager output>
      stable
          ✓ @vf-<scope>/ui  1.0.0  (latest)
          ✗ @vf-<scope>/lib  1.0.0  pnpm publish failed with exit code 1 in <repo>/packages/lib
          • @vf-<scope>/app  1.0.0  (skipped)

      Git tags
        ✓ @vf-<scope>/ui@1.0.0  created
        ✓ @vf-<scope>/tool@1.0.0  created
      ",
      }
    `);
  });
});

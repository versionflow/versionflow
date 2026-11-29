import { describe, expect, test } from 'vitest';

import type { VersionflowConfig } from '@versionflow/config';
import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { PublishSnapshotFlags } from '../publish-snapshot-flags.js';
import { resolvePublishSnapshotFlags } from '../resolve-publish-snapshot-flags.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';
import { packageDetails } from '../../../test-support/package-details.js';

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    product: {
      type: 'stable',
      releaseBranch: 'main',
      include: ['app', 'ui', 'secret'],
    },
  },
  snapshot: { registry: 'http://config.example', tag: 'config-tag' },
};

const CONFIG_WITHOUT_SNAPSHOT: VersionflowConfig = {
  releaseFlows: CONFIG.releaseFlows,
};

const STATE: PackagesState = {
  app: packageDetails('app', '1.0.0'),
  ui: packageDetails('ui', '1.0.0'),
  secret: packageDetails('secret', '1.0.0', { packageJson: { private: true } }),
  tool: packageDetails('tool', '1.0.0'),
};

function resolve(
  flags: PublishSnapshotFlags,
  overrides: {
    config?: VersionflowConfig;
    packagesState?: PackagesState;
    interactive?: boolean;
  } = {},
) {
  return resolvePublishSnapshotFlags({
    flags,
    config: overrides.config ?? CONFIG,
    packagesState: overrides.packagesState ?? STATE,
    interactive: overrides.interactive ?? false,
    workspaceRoot: '/ws',
  });
}

function problemsOf(result: ReturnType<typeof resolve>) {
  return 'problems' in result ? result.problems.map(stripAnsi) : [];
}

function optionsOf(result: ReturnType<typeof resolve>) {
  if ('problems' in result) {
    throw new Error(`unexpected problems: ${result.problems.join('; ')}`);
  }
  return result.options;
}

const OK = { packages: ['app'], yes: true };

describe('resolvePublishSnapshotFlags', () => {
  describe('--packages', () => {
    test('trims names, drops empty entries and duplicates', () => {
      expect(
        optionsOf(
          resolve(
            { ...OK, packages: ['a', ' b', '', 'a'] },
            {
              packagesState: {
                a: packageDetails('a', '1.0.0'),
                b: packageDetails('b', '1.0.0'),
              },
              config: {
                ...CONFIG,
                releaseFlows: {
                  f: {
                    type: 'stable',
                    releaseBranch: 'main',
                    include: ['a', 'b'],
                  },
                },
              },
            },
          ),
        ).packages,
      ).toEqual(['a', 'b']);
    });

    test('rejects an all-empty list', () => {
      expect(problemsOf(resolve({ ...OK, packages: [' ', ''] }))).toContain(
        '--packages must name at least one package',
      );
    });

    test('reports unknown, unflowed and private packages together', () => {
      const problems = problemsOf(
        resolve({ ...OK, packages: ['x', 'tool', 'secret'] }),
      );
      expect(problems).toContain(
        'Package "x" passed to --packages is not in the workspace',
      );
      expect(problems).toContain(
        'Package "tool" passed to --packages is not included in any release flow',
      );
      expect(problems).toContain(
        'Package "secret" passed to --packages is private and is never published',
      );
    });

    test('two bad names give two problems', () => {
      expect(problemsOf(resolve({ ...OK, packages: ['x', 'y'] }))).toHaveLength(
        2,
      );
    });
  });

  describe('registry', () => {
    test('flag wins over config', () => {
      expect(
        optionsOf(resolve({ ...OK, registry: 'https://flag.example' }))
          .registryUrl,
      ).toBe('https://flag.example/');
    });

    test('config is used when the flag is absent', () => {
      expect(optionsOf(resolve(OK)).registryUrl).toBe('http://config.example/');
    });

    test('ends the URL with exactly one slash, as npm prints it', () => {
      expect(
        optionsOf(resolve({ ...OK, registry: 'https://r.example/npm//' }))
          .registryUrl,
      ).toBe('https://r.example/npm/');
    });

    test('is required', () => {
      expect(
        problemsOf(resolve(OK, { config: CONFIG_WITHOUT_SNAPSHOT })),
      ).toContain(
        'A snapshot registry is required: pass --registry or set "snapshot.registry" in .versionflow/config.json',
      );
    });

    test('must be an http(s) URL', () => {
      expect(
        problemsOf(resolve({ ...OK, registry: 'localhost:4873' })),
      ).toContain('--registry must be a URL, got "localhost:4873"');
      expect(
        problemsOf(resolve({ ...OK, registry: 'ftp://x.example' })),
      ).toContain('--registry must be a URL, got "ftp://x.example"');
    });

    test('a rejected value is shown without its credentials', () => {
      expect(
        problemsOf(resolve({ ...OK, registry: 'ftp://user:secret@x.example' })),
      ).toContain('--registry must be a URL, got "ftp://x.example/"');
      expect(
        problemsOf(
          resolve({ ...OK, registry: 'https://user:secret@x.example:port' }),
        ),
      ).toContain('--registry must be a URL, got "https://x.example:port"');
      expect(
        problemsOf(
          resolve(
            { ...OK },
            {
              config: {
                releaseFlows: CONFIG.releaseFlows,
                snapshot: { registry: 'user:secret@x.example' },
              },
            },
          ),
        ),
      ).toContain('--registry must be a URL, got "x.example"');
    });
  });

  describe('tag', () => {
    test('flag > config > default', () => {
      expect(optionsOf(resolve({ ...OK, tag: 'flag' })).tag).toBe('flag');
      expect(optionsOf(resolve(OK)).tag).toBe('config-tag');
      expect(
        optionsOf(
          resolve(
            { ...OK, registry: 'http://r.example' },
            { config: CONFIG_WITHOUT_SNAPSHOT },
          ),
        ).tag,
      ).toBe('snapshot');
    });

    test('must not be empty', () => {
      expect(problemsOf(resolve({ ...OK, tag: '  ' }))).toContain(
        '--tag must not be empty',
      );
    });

    test('must not be "latest", from the flag or the config', () => {
      const problem = '--tag must not be "latest" for a snapshot release';

      expect(problemsOf(resolve({ ...OK, tag: 'latest' }))).toContain(problem);
      expect(
        problemsOf(
          resolve(OK, {
            config: {
              ...CONFIG,
              snapshot: { registry: 'http://config.example', tag: 'latest' },
            },
          }),
        ),
      ).toContain(problem);
    });

    test('must be a valid npm dist-tag', () => {
      expect(problemsOf(resolve({ ...OK, tag: 'v1' }))).toContain(
        '--tag must not be a valid SemVer range — npm refuses tags like "v1" or "1.x". Use a name such as "v1-lts" or "latest-1"',
      );
      expect(problemsOf(resolve({ ...OK, tag: 'pr/1' }))).toContain(
        '--tag must be a valid npm dist-tag: letters, digits and URL-safe characters such as "-", "_" and "." only',
      );
    });
  });

  describe('non-interactive', () => {
    test('requires --packages and --yes', () => {
      const problems = problemsOf(resolve({}));
      expect(problems).toContain(
        '--packages is required when not running interactively',
      );
      expect(problems).toContain(
        '--yes is required when not running interactively',
      );
    });

    test('--dry-run stands in for --yes', () => {
      const problems = problemsOf(resolve({ dryRun: true }));
      expect(problems).not.toContain(
        '--yes is required when not running interactively',
      );
    });
  });

  test('interactive without --packages leaves packages to the prompt', () => {
    expect(
      optionsOf(resolve({}, { interactive: true })).packages,
    ).toBeUndefined();
  });

  test('leaves "every flowed package is private" to the run, as nothing to do', () => {
    const packagesState: PackagesState = {
      app: packageDetails('app', '1.0.0', { packageJson: { private: true } }),
      ui: packageDetails('ui', '1.0.0', { packageJson: { private: true } }),
      secret: packageDetails('secret', '1.0.0', {
        packageJson: { private: true },
      }),
    };
    expect(
      optionsOf(resolve({}, { packagesState, interactive: true })).packages,
    ).toBeUndefined();
  });
});

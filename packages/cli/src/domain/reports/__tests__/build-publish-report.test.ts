import type {
  PublishPlan,
  PublishResults,
} from '../../../shared/types/publish.js';
import { describe, expect, test } from 'vitest';

import { buildPublishReport } from '../build-publish-report.js';
import { publishPlanEntry } from '../../../test-support/publish-plan-entry.js';

const DEFAULT_REGISTRY = 'https://registry.npmjs.org/';

function entry(name: string) {
  return { flow: 'main', name, version: '1.0.0' };
}

function plan(
  packagesToPublish: PublishPlan['packagesToPublish'],
  alreadyPublished: PublishPlan['alreadyPublished'] = [],
): PublishPlan {
  return { packagesToPublish, alreadyPublished };
}

const RUN = { branch: 'main', dryRun: false, cancelled: false };

describe('buildPublishReport', () => {
  test('real run, all published', () => {
    const report = buildPublishReport({
      ...RUN,
      plan: plan([
        publishPlanEntry('core'),
        publishPlanEntry('react', {
          registryUrl: 'https://npm.pkg.github.com/',
        }),
      ]),
      results: {
        published: [
          { ...entry('core'), tag: 'latest' },
          { ...entry('react'), tag: 'latest' },
        ],
        failed: [],
        skipped: [],
      },
    });

    expect(report).toEqual({
      dryRun: false,
      cancelled: false,
      branch: 'main',
      success: true,
      packages: [
        {
          name: 'core',
          flow: 'main',
          version: '1.0.0',
          tag: 'latest',
          registry: DEFAULT_REGISTRY,
          outcome: 'published',
        },
        {
          name: 'react',
          flow: 'main',
          version: '1.0.0',
          tag: 'latest',
          registry: 'https://npm.pkg.github.com/',
          outcome: 'published',
        },
      ],
    });
  });

  test('real run with a failure', () => {
    const results: PublishResults = {
      published: [{ ...entry('a'), tag: 'latest' }],
      failed: [{ ...entry('b'), error: 'boom' }],
      skipped: [entry('c')],
    };

    const report = buildPublishReport({
      ...RUN,
      plan: plan([
        publishPlanEntry('a'),
        publishPlanEntry('b'),
        publishPlanEntry('c'),
      ]),
      results,
    });

    expect(report.success).toBe(false);
    expect(report.packages).toEqual([
      {
        name: 'a',
        flow: 'main',
        version: '1.0.0',
        tag: 'latest',
        registry: DEFAULT_REGISTRY,
        outcome: 'published',
      },
      {
        name: 'b',
        flow: 'main',
        version: '1.0.0',
        tag: 'latest',
        registry: DEFAULT_REGISTRY,
        outcome: 'failed',
        error: 'boom',
      },
      {
        name: 'c',
        flow: 'main',
        version: '1.0.0',
        tag: 'latest',
        registry: DEFAULT_REGISTRY,
        outcome: 'skipped',
      },
    ]);
  });

  test('dry run', () => {
    const report = buildPublishReport({
      ...RUN,
      dryRun: true,
      plan: plan([
        publishPlanEntry('a', { tag: 'next' }),
        publishPlanEntry('b'),
      ]),
    });

    expect(report.dryRun).toBe(true);
    expect(report.success).toBe(true);
    expect(report.packages.map((p) => [p.name, p.tag, p.outcome])).toEqual([
      ['a', 'next', 'pending'],
      ['b', 'latest', 'pending'],
    ]);
  });

  test('cancelled', () => {
    const report = buildPublishReport({
      ...RUN,
      cancelled: true,
      plan: plan([publishPlanEntry('a')]),
    });

    expect(report.cancelled).toBe(true);
    expect(report.success).toBe(false);
    expect(report.packages.map((p) => p.outcome)).toEqual(['pending']);
  });

  test('nothing to publish', () => {
    const report = buildPublishReport({
      ...RUN,
      plan: plan([], [entry('a')]),
    });

    expect(report.success).toBe(true);
    expect(report.packages).toEqual([
      {
        name: 'a',
        flow: 'main',
        version: '1.0.0',
        outcome: 'alreadyPublished',
      },
    ]);
    expect(report.packages[0]).not.toHaveProperty('tag');
    expect(report.packages[0]).not.toHaveProperty('registry');
  });

  test('orders packages to publish before already-published ones', () => {
    const report = buildPublishReport({
      ...RUN,
      dryRun: true,
      plan: plan(
        [publishPlanEntry('b'), publishPlanEntry('a')],
        [entry('z'), entry('c')],
      ),
    });

    expect(report.packages.map((p) => p.name)).toEqual(['b', 'a', 'z', 'c']);
  });

  test('JSON key order matches the contract', () => {
    const report = buildPublishReport({
      ...RUN,
      plan: plan([publishPlanEntry('a')]),
      results: {
        published: [],
        failed: [{ ...entry('a'), error: 'boom' }],
        skipped: [],
      },
    });

    expect(Object.keys(report)).toEqual([
      'dryRun',
      'cancelled',
      'branch',
      'success',
      'packages',
    ]);
    expect(Object.keys(report.packages[0] ?? {})).toEqual([
      'name',
      'flow',
      'version',
      'tag',
      'registry',
      'outcome',
      'error',
    ]);
  });

  describe('gitTags', () => {
    const HEAD = 'a'.repeat(40);
    const OTHER = 'b'.repeat(40);
    const published = {
      published: [{ ...entry('core'), tag: 'latest' }],
      failed: [],
      skipped: [],
    };

    test('omitted when the run has none, as on publish-snapshot', () => {
      const report = buildPublishReport({
        ...RUN,
        plan: plan([publishPlanEntry('core')]),
        results: published,
      });

      expect(report).not.toHaveProperty('gitTags');
    });

    test('lists every tag after the packages, with only its own fields', () => {
      const report = buildPublishReport({
        ...RUN,
        plan: plan([publishPlanEntry('core')]),
        results: published,
        gitTags: [
          {
            name: 'core@1.0.0',
            package: 'core',
            flow: 'main',
            version: '1.0.0',
            commit: HEAD,
            outcome: 'created',
          },
          {
            name: 'old@0.1.0',
            package: 'old',
            flow: 'main',
            version: '0.1.0',
            commit: HEAD,
            outcome: 'conflict',
            existingCommit: OTHER,
          },
        ],
      });

      expect(report.success).toBe(true);
      expect(Object.keys(report)).toEqual([
        'dryRun',
        'cancelled',
        'branch',
        'success',
        'packages',
        'gitTags',
      ]);
      expect(report.gitTags).toEqual([
        {
          name: 'core@1.0.0',
          package: 'core',
          flow: 'main',
          version: '1.0.0',
          commit: HEAD,
          outcome: 'created',
        },
        {
          name: 'old@0.1.0',
          package: 'old',
          flow: 'main',
          version: '0.1.0',
          commit: HEAD,
          outcome: 'conflict',
          existingCommit: OTHER,
        },
      ]);
    });

    test('a failed tag fails the run', () => {
      const report = buildPublishReport({
        ...RUN,
        plan: plan([publishPlanEntry('core')]),
        results: published,
        gitTags: [
          {
            name: 'core@1.0.0',
            package: 'core',
            flow: 'main',
            version: '1.0.0',
            commit: HEAD,
            outcome: 'failed',
            error: 'boom',
          },
        ],
      });

      expect(report.success).toBe(false);
      expect(report.packages[0]?.outcome).toBe('published');
      expect(report.gitTags?.[0]).toMatchObject({
        outcome: 'failed',
        error: 'boom',
      });
    });
  });

  test('never reports the credentials of a registry URL', () => {
    const report = buildPublishReport({
      ...RUN,
      dryRun: true,
      plan: plan([
        publishPlanEntry('core', {
          registryUrl: 'https://user:secret@registry.example.test/',
        }),
      ]),
      results: undefined,
    });

    expect(JSON.stringify(report)).not.toContain('secret');
    expect(report.packages[0]?.registry).toBe('https://registry.example.test/');
  });
});

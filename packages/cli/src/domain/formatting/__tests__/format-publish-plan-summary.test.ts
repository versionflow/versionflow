import { describe, expect, test } from 'vitest';

import { stripAnsi } from '../../../test-support/strip-ansi.js';
import type { PublishPlan } from '../../../shared/types/publish.js';
import { formatPublishPlanSummary } from '../format-publish-plan-summary.js';
import { publishPlanEntry } from '../../../test-support/publish-plan-entry.js';

describe('formatPublishPlanSummary', () => {
  test('groups packages under their own flow heading, not a flattened list', () => {
    const plan: PublishPlan = {
      packagesToPublish: [
        {
          flow: 'stable',
          name: 'pkg-a',
          absoluteDirPath: '/x',
          version: '1.2.0',
          tag: 'latest',
          registryUrl: 'https://registry.npmjs.org/',
        },
        {
          flow: 'internal',
          name: 'pkg-d',
          absoluteDirPath: '/y',
          version: '4.0.0-next.1',
          tag: 'next',
          registryUrl: 'https://registry.npmjs.org/',
        },
      ],
      alreadyPublished: [
        {
          flow: 'internal',
          name: 'pkg-b',
          version: '2.0.0-next.1',
        },
      ],
    };

    const output = formatPublishPlanSummary(plan);

    const stableHeadingIndex = output.indexOf('stable');
    const internalHeadingIndex = output.indexOf('internal');
    const pkgAIndex = output.indexOf('pkg-a');
    const pkgDIndex = output.indexOf('pkg-d');
    const pkgBIndex = output.indexOf('pkg-b');

    expect(stableHeadingIndex).toBeGreaterThanOrEqual(0);
    expect(internalHeadingIndex).toBeGreaterThan(stableHeadingIndex);

    // pkg-a belongs under the 'stable' heading, before the 'internal' heading.
    expect(pkgAIndex).toBeGreaterThan(stableHeadingIndex);
    expect(pkgAIndex).toBeLessThan(internalHeadingIndex);

    // pkg-d and pkg-b belong under the 'internal' heading, which comes after it.
    expect(pkgDIndex).toBeGreaterThan(internalHeadingIndex);
    expect(pkgBIndex).toBeGreaterThan(internalHeadingIndex);
  });

  test('renders the correct version and tag on each package line', () => {
    const plan: PublishPlan = {
      packagesToPublish: [
        {
          flow: 'stable',
          name: 'pkg-a',
          absoluteDirPath: '/x',
          version: '1.2.0',
          tag: 'latest',
          registryUrl: 'https://registry.npmjs.org/',
        },
        {
          flow: 'internal',
          name: 'pkg-d',
          absoluteDirPath: '/y',
          version: '4.0.0-next.1',
          tag: 'next',
          registryUrl: 'https://registry.npmjs.org/',
        },
      ],
      alreadyPublished: [
        {
          flow: 'internal',
          name: 'pkg-b',
          version: '2.0.0-next.1',
        },
      ],
    };

    const output = formatPublishPlanSummary(plan);
    const lines = output.split('\n');

    const pkgALine = lines.find((line) => line.includes('pkg-a'));
    const pkgDLine = lines.find((line) => line.includes('pkg-d'));
    const pkgBLine = lines.find((line) => line.includes('pkg-b'));

    expect(pkgALine).toBeDefined();
    if (pkgALine) {
      expect(pkgALine).toContain('1.2.0');
      expect(pkgALine).toContain('latest');
      // Ensure the fields aren't swapped: pkg-a's version must not carry pkg-d's tag.
      expect(pkgALine).not.toContain('next');
      // Intra-line order: version must appear before tag
      const pkgAVersionIndex = pkgALine.indexOf('1.2.0');
      const pkgATagIndex = pkgALine.indexOf('latest');
      expect(pkgAVersionIndex).toBeGreaterThanOrEqual(0);
      expect(pkgATagIndex).toBeGreaterThanOrEqual(0);
      expect(pkgAVersionIndex).toBeLessThan(pkgATagIndex);
    }

    expect(pkgDLine).toBeDefined();
    if (pkgDLine) {
      expect(pkgDLine).toContain('4.0.0-next.1');
      expect(pkgDLine).toContain('next');
      expect(pkgDLine).not.toContain('latest');
      // Intra-line order: version must appear before tag
      const pkgDVersionIndex = pkgDLine.indexOf('4.0.0-next.1');
      const pkgDTagIndex = pkgDLine.indexOf('next');
      expect(pkgDVersionIndex).toBeGreaterThanOrEqual(0);
      expect(pkgDTagIndex).toBeGreaterThanOrEqual(0);
      expect(pkgDVersionIndex).toBeLessThan(pkgDTagIndex);
    }

    expect(pkgBLine).toBeDefined();
    expect(pkgBLine).toContain('2.0.0-next.1');
  });

  test('indents section headings one level and package rows two levels', () => {
    const plan: PublishPlan = {
      packagesToPublish: [
        {
          flow: 'stable',
          name: 'pkg-a',
          absoluteDirPath: '/x',
          version: '1.2.0',
          tag: 'latest',
          registryUrl: 'https://registry.npmjs.org/',
        },
      ],
      alreadyPublished: [],
    };

    const lines = stripAnsi(formatPublishPlanSummary(plan)).split('\n');
    const flowIndex = lines.indexOf('stable');

    expect(flowIndex).toBeGreaterThanOrEqual(0);
    expect(lines[flowIndex + 1]).toBe('  To publish');
    expect(lines[flowIndex + 2]).toBe('    pkg-a  1.2.0  (latest)');
  });
});

describe('formatPublishPlanSummary registry reporting', () => {
  const NPM = 'https://registry.npmjs.org/';
  const GITHUB = 'https://npm.pkg.github.com/';

  test('states the registry once when every package shares one', () => {
    const output = stripAnsi(
      formatPublishPlanSummary({
        packagesToPublish: [
          publishPlanEntry('pkg-a', { flow: 'stable', registryUrl: NPM }),
          publishPlanEntry('pkg-b', { flow: 'stable', registryUrl: NPM }),
        ],
        alreadyPublished: [{ flow: 'stable', name: 'pkg-c', version: '0.9.0' }],
      }),
    );

    expect(output).toContain(`Registry: ${NPM}`);
    expect(output.split(NPM)).toHaveLength(2);
  });

  test('states the registry per package when they differ', () => {
    const output = stripAnsi(
      formatPublishPlanSummary({
        packagesToPublish: [
          publishPlanEntry('pkg-a', { flow: 'stable', registryUrl: NPM }),
          publishPlanEntry('pkg-b', { flow: 'stable', registryUrl: GITHUB }),
        ],
        alreadyPublished: [],
      }),
    );

    expect(output).not.toContain('Registry:');

    const rowForA = output.split('\n').find((line) => line.includes('pkg-a'));
    const rowForB = output.split('\n').find((line) => line.includes('pkg-b'));

    expect(rowForA).toContain(NPM);
    expect(rowForB).toContain(GITHUB);
  });

  test('says nothing about a registry when there is nothing to report', () => {
    const output = stripAnsi(
      formatPublishPlanSummary({
        packagesToPublish: [],
        alreadyPublished: [],
      }),
    );

    expect(output).not.toContain('Registry');
  });

  test('never shows the credentials of a registry URL', () => {
    const entry = {
      flow: 'stable',
      absoluteDirPath: '/x',
      version: '1.2.0',
      tag: 'latest',
    };
    const shared: PublishPlan = {
      packagesToPublish: [
        {
          ...entry,
          name: 'pkg-a',
          registryUrl: 'https://user:secret@registry.example.test/',
        },
      ],
      alreadyPublished: [],
    };
    const perPackage: PublishPlan = {
      packagesToPublish: [
        ...shared.packagesToPublish,
        { ...entry, name: 'pkg-b', registryUrl: 'https://registry.npmjs.org/' },
      ],
      alreadyPublished: [],
    };

    for (const plan of [shared, perPackage]) {
      const output = stripAnsi(formatPublishPlanSummary(plan));

      expect(output).toContain('https://registry.example.test/');
      expect(output).not.toContain('secret');
      expect(output).not.toContain('user');
    }
  });
});

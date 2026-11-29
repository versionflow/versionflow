import type { PackageJSON } from '@manypkg/tools';
import { describe, expect, it } from 'vitest';
import { buildSnapshotPackageJson } from '../build-snapshot-package-json.js';

const SNAPSHOT_VERSION = '0.0.0-20261020143005';
const REGISTRY_URL = 'http://reg.test/';
const SNAPSHOT_PACKAGE_NAMES = new Set(['@s/a', '@s/b']);

function build(packageJson: PackageJSON) {
  return buildSnapshotPackageJson({
    packageJson,
    snapshotVersion: SNAPSHOT_VERSION,
    snapshotPackageNames: SNAPSHOT_PACKAGE_NAMES,
    registryUrl: REGISTRY_URL,
    tag: 'pr-12',
  });
}

describe('buildSnapshotPackageJson', () => {
  it('sets the snapshot version', () => {
    expect(build({ name: '@s/a', version: '1.0.0' }).version).toBe(
      SNAPSHOT_VERSION,
    );
  });

  const pinnedFields: (
    | 'dependencies'
    | 'optionalDependencies'
    | 'peerDependencies'
  )[] = ['dependencies', 'optionalDependencies', 'peerDependencies'];

  describe.each(pinnedFields)('%s', (field) => {
    it.each(['workspace:*', 'workspace:^', 'workspace:~1.0.0', '^1.2.0'])(
      'pins a snapshot package declared as %s',
      (specifier) => {
        const result = build({
          name: '@s/a',
          version: '1.0.0',
          [field]: { '@s/b': specifier },
        });
        expect(result[field]).toEqual({
          '@s/b': SNAPSHOT_VERSION,
        });
      },
    );
  });

  it('leaves packages outside the snapshot set and external packages unchanged', () => {
    const result = build({
      name: '@s/a',
      version: '1.0.0',
      dependencies: {
        '@s/c': 'workspace:*',
        lodash: '^4.0.0',
      },
    });
    expect(result.dependencies).toEqual({
      '@s/c': 'workspace:*',
      lodash: '^4.0.0',
    });
  });

  it('leaves devDependencies unchanged', () => {
    const result = build({
      name: '@s/a',
      version: '1.0.0',
      devDependencies: { '@s/b': 'workspace:*' },
    });
    expect(result.devDependencies).toEqual({ '@s/b': 'workspace:*' });
  });

  it('overrides publishConfig registry and tag and preserves access', () => {
    // `tag` is a valid npm publishConfig field that @manypkg's type omits.
    const publishConfig: NonNullable<PackageJSON['publishConfig']> & {
      tag: string;
    } = {
      access: 'restricted',
      registry: 'http://other/',
      tag: 'latest',
    };
    const result = build({ name: '@s/a', version: '1.0.0', publishConfig });
    expect(result.publishConfig).toEqual({
      access: 'restricted',
      registry: REGISTRY_URL,
      tag: 'pr-12',
    });
  });

  it('creates publishConfig with only registry and tag when absent', () => {
    const result = build({ name: '@s/a', version: '1.0.0' });
    expect(result.publishConfig).toEqual({
      registry: REGISTRY_URL,
      tag: 'pr-12',
    });
  });

  it('does not mutate its input', () => {
    const packageJson: PackageJSON = {
      name: '@s/a',
      version: '1.0.0',
      dependencies: { '@s/b': 'workspace:*' },
      publishConfig: { registry: 'http://other/' },
    };
    const before = structuredClone(packageJson);
    build(packageJson);
    expect(packageJson).toEqual(before);
  });
});

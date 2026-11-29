import { describe, expect, test } from 'vitest';

import type { ReleaseFlow, VersionflowConfig } from '@versionflow/config';
import { validateChangesetSchema } from '../validate-changeset-schema.js';

const FLOW_CONFIG: ReleaseFlow = {
  type: 'stable',
  include: ['app'],
  releaseBranch: 'main',
};
const CONFIG: VersionflowConfig = { releaseFlows: { stable: FLOW_CONFIG } };

describe('validateChangesetSchema', () => {
  test('returns the front matter as the schema outputs it, and the flow config', () => {
    const raw = {
      bumpType: 'patch',
      changelogCategoryLabel: 'Fixes',
      packages: ['ghost'],
    };

    const result = validateChangesetSchema(CONFIG, raw, 'stable');

    if ('problems' in result) {
      throw new Error('expected the schema check to pass');
    }
    expect(result.changesetFrontMatter).toStrictEqual({
      bumpType: 'patch',
      packages: ['ghost'],
      changelogCategoryLabel: 'Fixes',
    });
    expect(result.flowConfig).toBe(FLOW_CONFIG);
  });

  test('reports schema problems, "Property is required" at the path of a missing property', () => {
    expect(
      validateChangesetSchema(
        CONFIG,
        { bumpType: 'minor', changelogCategoryLabel: 'F' },
        'stable',
      ),
    ).toStrictEqual({
      problems: [
        {
          message: 'Property is required',
          location: { kind: 'json', value: 'packages' },
        },
      ],
    });
  });

  test('throws for a flow the config does not define', () => {
    expect(() =>
      validateChangesetSchema(
        CONFIG,
        { bumpType: 'minor', changelogCategoryLabel: 'F', packages: ['app'] },
        'nope',
      ),
    ).toThrow(
      'No flow config found while validating changeset front matter for flow: nope.',
    );
  });
});

import { buildConfigJsonSchema, getConfigSchemaUrl } from '@versionflow/config';
import { describe, expect, test } from 'vitest';

import { Ajv } from 'ajv';
import type { VersionflowConfig } from '@versionflow/config';
import { withSchemaReference } from '../with-schema-reference.js';

/** The config `init --yes` writes for the packages `app` and `ui`. */
const CONFIG: VersionflowConfig = {
  releaseFlows: {
    default: {
      type: 'stable',
      releaseBranch: 'main',
      include: ['app', 'ui'],
    },
  },
};

describe('withSchemaReference', () => {
  test('puts "$schema" first, pointing at the installed config package', () => {
    const referenced = withSchemaReference(CONFIG);

    expect(Object.keys(referenced)[0]).toBe('$schema');
    expect(referenced.$schema).toBe(getConfigSchemaUrl());
    expect(referenced.$schema).toMatch(
      /^https:\/\/unpkg\.com\/@versionflow\/config@\d+\.\d+\.\d+[^/]*\/schema\.json$/,
    );
  });

  test('keeps the rest of the config unchanged', () => {
    expect(withSchemaReference(CONFIG)).toEqual({
      $schema: expect.stringMatching(/^https:\/\/unpkg\.com\//) as unknown,
      releaseFlows: {
        default: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['app', 'ui'],
        },
      },
    });
  });

  test('produces a default config the generated JSON Schema accepts', () => {
    const validate = new Ajv({ validateFormats: false }).compile(
      buildConfigJsonSchema(),
    );

    expect(validate(withSchemaReference(CONFIG))).toBe(true);
  });
});

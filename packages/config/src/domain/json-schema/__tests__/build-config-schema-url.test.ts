import { describe, expect, test } from 'vitest';

import { buildConfigSchemaUrl } from '../build-config-schema-url.js';

describe('buildConfigSchemaUrl', () => {
  test('points at the schema published with the given package version', () => {
    expect(
      buildConfigSchemaUrl({ name: '@versionflow/config', version: '1.2.3' }),
    ).toBe('https://unpkg.com/@versionflow/config@1.2.3/schema.json');
  });
});

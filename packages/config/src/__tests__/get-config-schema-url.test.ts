import { describe, expect, test } from 'vitest';

import { getConfigSchemaUrl } from '../get-config-schema-url.js';

describe('getConfigSchemaUrl', () => {
  test('points at the schema published with a version of this package', () => {
    expect(getConfigSchemaUrl()).toMatch(
      /^https:\/\/unpkg\.com\/@versionflow\/config@[^/]+\/schema\.json$/,
    );
  });
});

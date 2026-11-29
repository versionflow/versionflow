import { describe, expect, it } from 'vitest';

import { createRepo } from '@versionflow/test-fixtures/repo';
import { PRESETS } from '../src/presets.js';

describe('presets', () => {
  it.each(Object.entries(PRESETS))(
    '%s produces a repo the CLI accepts',
    async (_, spec) => {
      const repo = await createRepo(spec);
      const result = await repo.run(['version']);

      expect(result.exitCode).toBe(0);
    },
  );
});

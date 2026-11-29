import { createRequire } from 'node:module';

/**
 * The name and version from this package's own `package.json`. The relative
 * path holds from both `src/effects/process/` (tests) and
 * `dist/effects/process/` (runtime).
 */
export function readPackageIdentity(): { name: string; version: string } {
  const require = createRequire(import.meta.url);
  const { name, version } = require('../../../package.json') as {
    name: string;
    version: string;
  };

  return { name, version };
}

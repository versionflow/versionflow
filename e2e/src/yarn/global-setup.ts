import { execFile } from 'node:child_process';
import os from 'node:os';
import { packageManagerProfiles } from '@versionflow/test-fixtures/fixture';
import { promisify } from 'node:util';

/**
 * Make sure Corepack can run the fixtures' pinned Yarn before any test needs
 * it. The first run downloads that Yarn into Corepack's cache (network needed
 * once); after that it works offline. Failing here gives one clear error
 * instead of every Yarn test failing on its own.
 */
export default async function setup() {
  const { packageManagerField } = packageManagerProfiles.yarn;

  try {
    // Outside the repo: Corepack refuses a Yarn run under this repo's
    // `"packageManager": "pnpm@…"`.
    await promisify(execFile)('corepack', [packageManagerField, '--version'], {
      cwd: os.tmpdir(),
      env: { ...process.env, COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' },
    });
  } catch (error) {
    throw new Error(
      `The Yarn fixtures need Corepack to run ${packageManagerField}. Install Corepack (bundled with Node.js < 25; otherwise \`npm i -g corepack\`) and allow it to download Yarn once. See e2e/README.md.`,
      { cause: error },
    );
  }
}

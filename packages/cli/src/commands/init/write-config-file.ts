import type { VersionflowConfig } from '@versionflow/config';
import { makeDirectory, writeTextFile } from '../../effects/fs/index.js';
import { filePath } from '../../domain/formatting/index.js';
import { getConfigAbsolutePath } from '@versionflow/config';
import { logger } from '../../effects/terminal/index.js';
import path from 'node:path';
import { withSchemaReference } from './with-schema-reference.js';
import { getWorkspaceRoot } from '../../effects/process/index.js';

/**
 * Writes `config`, with its `$schema` reference first, to
 * `.versionflow/config.json` under the workspace root, creating the directory
 * when needed, and logs where the file was written.
 */
export async function writeConfigFile(
  config: VersionflowConfig,
): Promise<void> {
  const configAbsolutePath = getConfigAbsolutePath(getWorkspaceRoot());

  // Make sure the directory for the config file exists before writing
  await makeDirectory(path.dirname(configAbsolutePath));

  await writeTextFile(
    configAbsolutePath,
    JSON.stringify(withSchemaReference(config), null, 2),
  );

  logger.info(
    `Configuration file written at ${filePath(configAbsolutePath, getWorkspaceRoot())}. It can be edited manually at any time.`,
  );
}

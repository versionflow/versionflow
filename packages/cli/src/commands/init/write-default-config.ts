import { getConfigAbsolutePath, validateConfig } from '@versionflow/config';

import { buildDefaultConfig } from './build-default-config.js';
import {
  formatFatalMessage,
  formatProblemGroup,
  hint,
} from '../../domain/formatting/index.js';
import { readWorkspacePackages } from '../../effects/workspace/index.js';
import { logger } from '../../effects/terminal/index.js';
import { writeConfigFile } from './write-config-file.js';
import { exitProcess, getWorkspaceRoot } from '../../effects/process/index.js';

export async function writeDefaultConfig(releaseBranch: string): Promise<void> {
  const packageNames = Object.keys(
    await readWorkspacePackages(getWorkspaceRoot()),
  );

  if (packageNames.length === 0) {
    logger.error(
      formatFatalMessage(
        'No workspace packages found. A release flow must include at least one package.',
      ),
    );
    exitProcess(1);
  }

  const config = buildDefaultConfig(packageNames, releaseBranch);

  // `buildDefaultConfig` cannot produce an invalid config on its own; this
  // guards against the schema and the builder drifting apart.
  const problems = validateConfig(config);

  if (problems.length > 0) {
    logger.error(
      formatProblemGroup(
        {
          fileAbsolutePath: getConfigAbsolutePath(getWorkspaceRoot()),
          activity: 'generating the default config',
          problems,
        },
        getWorkspaceRoot(),
      ),
    );
    logger.error(
      formatFatalMessage(
        'The generated default config is invalid. This is likely a bug in VersionFlow. Please report it to the maintainers.',
      ),
    );
    exitProcess(1);
  }

  await writeConfigFile(config);

  logger.info(
    hint(
      'Prerelease flows, change presets and linked versions can be added by editing the config file.',
    ),
  );
}

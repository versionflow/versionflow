import type {
  PackageManagerAdapter,
  PublishPlan,
  PublishResults,
} from '../../shared/types/publish.js';
import {
  getPackageScope,
  redactRegistryCredentialsInMessage,
} from '../../domain/publish-plan/index.js';
import { toErrorMessage } from '../../domain/formatting/index.js';
import { PROCESSES_STILL_RUNNING_ERROR_NAME } from '../../shared/constants/processes-still-running-error-name.js';

/**
 * Publishes every package in the plan, in plan order. On the first failure it
 * stops and marks the remaining packages as skipped; packages already
 * published stay published.
 * A failure's message is kept without the credentials of any URL in it.
 * With `overrideRegistry`, each package is published to its own planned
 * `registryUrl` instead of whatever the project's config resolves.
 *
 * With `abortSignal`, an abort stops the publish in progress (the promise
 * settles once the package manager has exited) and skips every package not
 * yet started. If the package manager could not be stopped, the publish's
 * error (named `PROCESSES_STILL_RUNNING_ERROR_NAME`) is thrown rather than
 * reported as a failure.
 */
export async function executePublishPlan(
  plan: PublishPlan,
  adapter: PackageManagerAdapter,
  options?: { overrideRegistry?: boolean; abortSignal?: AbortSignal },
): Promise<PublishResults> {
  const published: PublishResults['published'] = [];
  const failed: PublishResults['failed'] = [];
  const skipped: PublishResults['skipped'] = [];

  const abortSignal = options?.abortSignal;
  let stopped = false;

  for (const pkg of plan.packagesToPublish) {
    if (stopped || abortSignal?.aborted === true) {
      skipped.push({ flow: pkg.flow, name: pkg.name, version: pkg.version });
      continue;
    }

    try {
      const registryOverride = options?.overrideRegistry
        ? { url: pkg.registryUrl, scope: getPackageScope(pkg.name) }
        : undefined;
      // Only the arguments in use are passed.
      if (abortSignal !== undefined) {
        await adapter.publish(pkg.absoluteDirPath, pkg.tag, registryOverride, {
          abortSignal,
        });
      } else if (registryOverride !== undefined) {
        await adapter.publish(pkg.absoluteDirPath, pkg.tag, registryOverride);
      } else {
        await adapter.publish(pkg.absoluteDirPath, pkg.tag);
      }
      published.push({
        flow: pkg.flow,
        name: pkg.name,
        version: pkg.version,
        tag: pkg.tag,
      });
    } catch (error) {
      if (
        error instanceof Error &&
        error.name === PROCESSES_STILL_RUNNING_ERROR_NAME
      ) {
        throw error;
      }
      failed.push({
        flow: pkg.flow,
        name: pkg.name,
        version: pkg.version,
        error: redactRegistryCredentialsInMessage(toErrorMessage(error)),
      });
      stopped = true;
    }
  }

  return { published, failed, skipped };
}

import type { PublishPlan } from '../shared/types/publish.js';

/**
 * One package a publish plan releases: flow `main`, version `1.0.0`, tag
 * `latest`, the public npm registry and the directory `/repo/packages/<name>`,
 * unless `overrides` says otherwise.
 */
export function publishPlanEntry(
  name: string,
  overrides: Partial<PublishPlan['packagesToPublish'][number]> = {},
): PublishPlan['packagesToPublish'][number] {
  return {
    flow: 'main',
    name,
    absoluteDirPath: `/repo/packages/${name}`,
    version: '1.0.0',
    tag: 'latest',
    registryUrl: 'https://registry.npmjs.org/',
    ...overrides,
  };
}

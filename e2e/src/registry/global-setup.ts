import type { TestProject } from 'vitest/node';

import { startRegistry } from '@versionflow/test-fixtures/verdaccio';

declare module 'vitest' {
  interface ProvidedContext {
    registryUrl: string;
  }
}

export default async function setup(project: TestProject) {
  const registry = await startRegistry();

  project.provide('registryUrl', registry.url);

  return async () => {
    await registry.stop();
  };
}

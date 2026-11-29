import { inject } from 'vitest';

/** The URL of the run-wide Verdaccio instance. Only valid in the publish project. */
export function registryUrl(): string {
  return inject('registryUrl');
}

import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { PackageManagerAdapter } from '../../../shared/types/publish.js';
import { createRegistryUrlResolver } from '../create-registry-url-resolver.js';
import { fakePackageManagerAdapter } from '../../../test-support/fake-package-manager-adapter.js';

describe('createRegistryUrlResolver', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('asks the package manager for the registry configured for the scope', async () => {
    const getConfiguredRegistryUrl = vi
      .fn<PackageManagerAdapter['getConfiguredRegistryUrl']>()
      .mockResolvedValue('http://localhost:4873/');
    const adapter = fakePackageManagerAdapter({ getConfiguredRegistryUrl });
    const resolveRegistryUrl = createRegistryUrlResolver(adapter);

    await expect(resolveRegistryUrl('@scope')).resolves.toBe(
      'http://localhost:4873/',
    );
    expect(getConfiguredRegistryUrl).toHaveBeenCalledWith('@scope');
  });

  test('asks once per scope, however many packages it holds', async () => {
    const getConfiguredRegistryUrl = vi
      .fn<PackageManagerAdapter['getConfiguredRegistryUrl']>()
      .mockResolvedValue('https://registry.npmjs.org/');
    const adapter = fakePackageManagerAdapter({ getConfiguredRegistryUrl });
    const resolveRegistryUrl = createRegistryUrlResolver(adapter);

    await resolveRegistryUrl('@scope');
    await resolveRegistryUrl('@scope');

    expect(getConfiguredRegistryUrl).toHaveBeenCalledTimes(1);
  });

  test('asks separately for each distinct scope, and for unscoped packages', async () => {
    const getConfiguredRegistryUrl = vi
      .fn<PackageManagerAdapter['getConfiguredRegistryUrl']>()
      .mockResolvedValue('https://registry.npmjs.org/');
    const adapter = fakePackageManagerAdapter({ getConfiguredRegistryUrl });
    const resolveRegistryUrl = createRegistryUrlResolver(adapter);

    await resolveRegistryUrl('@one');
    await resolveRegistryUrl('@two');
    await resolveRegistryUrl(undefined);

    expect(getConfiguredRegistryUrl).toHaveBeenCalledTimes(3);
  });

  test('shares nothing between two resolvers over one adapter', async () => {
    const getConfiguredRegistryUrl = vi
      .fn<PackageManagerAdapter['getConfiguredRegistryUrl']>()
      .mockResolvedValue('https://registry.npmjs.org/');
    const adapter = fakePackageManagerAdapter({ getConfiguredRegistryUrl });

    await createRegistryUrlResolver(adapter)('@scope');
    await createRegistryUrlResolver(adapter)('@scope');

    expect(getConfiguredRegistryUrl).toHaveBeenCalledTimes(2);
  });

  test('remembers a rejection: two calls, one lookup, both reject', async () => {
    const getConfiguredRegistryUrl = vi
      .fn<PackageManagerAdapter['getConfiguredRegistryUrl']>()
      .mockResolvedValue('https://registry.npmjs.org/');
    const adapter = fakePackageManagerAdapter({ getConfiguredRegistryUrl });
    getConfiguredRegistryUrl.mockRejectedValueOnce(new Error('no config'));
    const resolveRegistryUrl = createRegistryUrlResolver(adapter);

    const first = resolveRegistryUrl('@scope');
    const second = resolveRegistryUrl('@scope');

    await expect(first).rejects.toThrow('no config');
    await expect(second).rejects.toThrow('no config');
    expect(getConfiguredRegistryUrl).toHaveBeenCalledTimes(1);
  });
});

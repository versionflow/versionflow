import { describe, expect, test, vi } from 'vitest';

import type {
  PackageManagerAdapter,
  PublishPlan,
} from '../../../shared/types/publish.js';
import { PROCESSES_STILL_RUNNING_ERROR_NAME } from '../../../shared/constants/processes-still-running-error-name.js';
import { executePublishPlan } from '../execute-publish-plan.js';
import { publishPlanEntry } from '../../../test-support/publish-plan-entry.js';
import { fakePackageManagerAdapter } from '../../../test-support/fake-package-manager-adapter.js';

describe('executePublishPlan', () => {
  test('publishes in plan order', async () => {
    const order: string[] = [];
    const adapter = fakePackageManagerAdapter({
      publish: (dir: string) => {
        order.push(dir);
        return Promise.resolve();
      },
    });
    const plan: PublishPlan = {
      packagesToPublish: [
        publishPlanEntry('pkg-b', { flow: 'y' }),
        publishPlanEntry('pkg-a', { flow: 'x' }),
      ],
      alreadyPublished: [],
    };

    const results = await executePublishPlan(plan, adapter);

    expect(order).toEqual(['/repo/packages/pkg-b', '/repo/packages/pkg-a']);
    expect(results.published.map((p) => p.name)).toEqual(['pkg-b', 'pkg-a']);
    expect(results.failed).toEqual([]);
    expect(results.skipped).toEqual([]);
  });

  test('stops on failure and marks remaining packages as skipped', async () => {
    const publish = vi.fn(() => Promise.reject(new Error('publish exploded')));
    const adapter = fakePackageManagerAdapter({ publish });
    const plan: PublishPlan = {
      packagesToPublish: [
        publishPlanEntry('pkg-a', { flow: 'x' }),
        publishPlanEntry('pkg-b', { flow: 'y' }),
      ],
      alreadyPublished: [],
    };

    const results = await executePublishPlan(plan, adapter);

    expect(results.published).toEqual([]);
    expect(results.failed).toEqual([
      { flow: 'x', name: 'pkg-a', version: '1.0.0', error: 'publish exploded' },
    ]);
    expect(results.skipped).toEqual([
      { flow: 'y', name: 'pkg-b', version: '1.0.0' },
    ]);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  test('reports a failure without the credentials of a registry URL in its message', async () => {
    const adapter = fakePackageManagerAdapter({
      publish: () =>
        Promise.reject(
          new Error(
            'Cannot publish /repo/pkg-a to https://user:secret@a.example.test/ with Yarn: its package.json sets publishConfig.registry to https://user:secret@b.example.test:port/, which Yarn always prefers.',
          ),
        ),
    });
    const plan: PublishPlan = {
      packagesToPublish: [publishPlanEntry('pkg-a', { flow: 'x' })],
      alreadyPublished: [],
    };

    const results = await executePublishPlan(plan, adapter);

    expect(results.failed).toEqual([
      {
        flow: 'x',
        name: 'pkg-a',
        version: '1.0.0',
        error:
          'Cannot publish /repo/pkg-a to https://a.example.test/ with Yarn: its package.json sets publishConfig.registry to https://b.example.test:port/, which Yarn always prefers.',
      },
    ]);
  });

  test('passes each package registry and scope when overrideRegistry is set', async () => {
    const publish = vi.fn(() => Promise.resolve());
    const plan: PublishPlan = {
      packagesToPublish: [
        {
          ...publishPlanEntry('@s/pkg-a', { flow: 'x', tag: 'snapshot' }),
          registryUrl: 'http://reg.test/',
        },
        {
          ...publishPlanEntry('plain', { flow: 'x', tag: 'snapshot' }),
          registryUrl: 'http://reg.test/',
        },
      ],
      alreadyPublished: [],
    };

    await executePublishPlan(plan, fakePackageManagerAdapter({ publish }), {
      overrideRegistry: true,
    });

    expect(publish).toHaveBeenNthCalledWith(
      1,
      '/repo/packages/@s/pkg-a',
      'snapshot',
      {
        url: 'http://reg.test/',
        scope: '@s',
      },
    );
    expect(publish).toHaveBeenNthCalledWith(
      2,
      '/repo/packages/plain',
      'snapshot',
      {
        url: 'http://reg.test/',
        scope: undefined,
      },
    );
  });

  test('publishes without a registry override when overrideRegistry is not set', async () => {
    const publish = vi.fn<PackageManagerAdapter['publish']>(() =>
      Promise.resolve(),
    );
    const plan: PublishPlan = {
      packagesToPublish: [publishPlanEntry('pkg-a', { flow: 'x' })],
      alreadyPublished: [],
    };

    const results = await executePublishPlan(
      plan,
      fakePackageManagerAdapter({ publish }),
    );

    expect(results.published).toEqual([
      { flow: 'x', name: 'pkg-a', version: '1.0.0', tag: 'latest' },
    ]);
    expect(publish.mock.calls[0]?.slice(0, 2)).toEqual([
      '/repo/packages/pkg-a',
      'latest',
    ]);
    expect(publish.mock.calls[0]?.[2]).toBeUndefined();
  });

  test('passes the abort signal to every publish, with the registry override when set', async () => {
    const publish = vi.fn(() => Promise.resolve());
    const abortSignal = new AbortController().signal;
    const plan: PublishPlan = {
      packagesToPublish: [publishPlanEntry('pkg-a', { flow: 'x' })],
      alreadyPublished: [],
    };

    await executePublishPlan(plan, fakePackageManagerAdapter({ publish }), {
      abortSignal,
    });
    await executePublishPlan(plan, fakePackageManagerAdapter({ publish }), {
      overrideRegistry: true,
      abortSignal,
    });

    expect(publish.mock.calls).toEqual([
      ['/repo/packages/pkg-a', 'latest', undefined, { abortSignal }],
      [
        '/repo/packages/pkg-a',
        'latest',
        { url: 'https://registry.npmjs.org/', scope: undefined },
        { abortSignal },
      ],
    ]);
  });

  test('skips every package not yet started once aborted', async () => {
    const controller = new AbortController();
    const publish = vi.fn(() => {
      // The abort lands while the first package publishes.
      controller.abort('SIGINT');
      return Promise.resolve();
    });
    const plan: PublishPlan = {
      packagesToPublish: [
        publishPlanEntry('pkg-a', { flow: 'x' }),
        publishPlanEntry('pkg-b', { flow: 'x' }),
        publishPlanEntry('pkg-c', { flow: 'x' }),
      ],
      alreadyPublished: [],
    };

    const results = await executePublishPlan(
      plan,
      fakePackageManagerAdapter({ publish }),
      {
        abortSignal: controller.signal,
      },
    );

    expect(publish).toHaveBeenCalledTimes(1);
    expect(results.published.map((p) => p.name)).toEqual(['pkg-a']);
    expect(results.skipped.map((p) => p.name)).toEqual(['pkg-b', 'pkg-c']);
  });

  test('publishes nothing when aborted before it starts', async () => {
    const controller = new AbortController();
    controller.abort('SIGTERM');
    const publish = vi.fn(() => Promise.resolve());
    const plan: PublishPlan = {
      packagesToPublish: [publishPlanEntry('pkg-a', { flow: 'x' })],
      alreadyPublished: [],
    };

    const results = await executePublishPlan(
      plan,
      fakePackageManagerAdapter({ publish }),
      {
        abortSignal: controller.signal,
      },
    );

    expect(publish).not.toHaveBeenCalled();
    expect(results.skipped.map((p) => p.name)).toEqual(['pkg-a']);
  });

  test('throws, rather than reporting a failure, when a publish could not be stopped', async () => {
    const controller = new AbortController();
    const stillRunning = new Error('pnpm was stopped, but 123 is running.');
    stillRunning.name = PROCESSES_STILL_RUNNING_ERROR_NAME;
    const publish = vi.fn(() => {
      controller.abort('SIGTERM');
      return Promise.reject(stillRunning);
    });
    const plan: PublishPlan = {
      packagesToPublish: [
        publishPlanEntry('pkg-a', { flow: 'x' }),
        publishPlanEntry('pkg-b', { flow: 'x' }),
      ],
      alreadyPublished: [],
    };

    await expect(
      executePublishPlan(plan, fakePackageManagerAdapter({ publish }), {
        abortSignal: controller.signal,
      }),
    ).rejects.toBe(stillRunning);
    expect(publish).toHaveBeenCalledTimes(1);
  });
});

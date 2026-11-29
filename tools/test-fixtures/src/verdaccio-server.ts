import { mkdtemp, rm } from 'node:fs/promises';

import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { runServer } from 'verdaccio';

export type StartedRegistry = {
  url: string;
  port: number;
  stop(): Promise<void>;
};

/**
 * Starts a Verdaccio registry on 127.0.0.1, on `options.port` or a free port,
 * with its own temporary storage and no uplinks: it knows only what is
 * published to it, and anyone may publish and unpublish. Resolves with its
 * URL, its port and `stop`, which closes the server and removes the storage.
 * Rejects when the server cannot start; the storage is removed then too.
 */
export async function startRegistry(
  options: { port?: number } = {},
): Promise<StartedRegistry> {
  const storage = await mkdtemp(path.join(os.tmpdir(), 'vf-e2e-registry-'));

  try {
    // `runServer` is declared to return `Promise<any>`; it resolves with a
    // Node `http.Server`.
    const server = (await runServer({
      storage,
      self_path: storage,
      // No uplinks: an unknown package is not looked up on npmjs.com.
      uplinks: {},
      packages: {
        '**': { access: '$all', publish: '$all', unpublish: '$all' },
      },
      // `log`, not `logs` — verdaccio 6.9.2 deprecates the plural form and
      // warns on it at startup.
      log: { type: 'stdout', format: 'pretty', level: 'error' },
    })) as Server;

    const port = await new Promise<number>((resolve, reject) => {
      // Node's http.Server emits 'error' (e.g. EADDRINUSE) instead of
      // invoking the listen callback when binding fails. Without this
      // listener the promise never settles and the unhandled 'error' event
      // crashes the process instead of producing a clean rejection.
      const onListenError = (error: Error) => {
        reject(
          new Error(`Verdaccio failed to start: ${error.message}`, {
            cause: error,
          }),
        );
      };

      server.once('error', onListenError);

      server.listen(options.port ?? 0, '127.0.0.1', () => {
        server.removeListener('error', onListenError);

        const address = server.address() as AddressInfo | null;

        if (!address) {
          reject(new Error('Verdaccio did not report a listening address'));
          return;
        }

        resolve(address.port);
      });
    });

    return {
      url: `http://127.0.0.1:${String(port)}/`,
      port,
      async stop() {
        await new Promise<void>((resolve) => {
          server.close(() => {
            resolve();
          });
        });
        await rm(storage, { recursive: true, force: true });
      },
    };
  } catch (error) {
    // Startup failed after the temp storage dir was created (runServer
    // threw, or the listen/bind step rejected above) — clean it up rather
    // than leaking it, and let the original failure propagate unchanged.
    await rm(storage, { recursive: true, force: true });
    throw error;
  }
}

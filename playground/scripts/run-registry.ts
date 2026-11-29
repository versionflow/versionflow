import { startRegistry } from '@versionflow/test-fixtures/verdaccio';

const registry = await startRegistry({ port: 4873 });

console.log(`Playground registry listening on ${registry.url}`);
console.log('Press Ctrl+C to stop.');

const stop = () => {
  void registry.stop().then(() => process.exit(0));
};

process.on('SIGINT', stop);
process.on('SIGTERM', stop);

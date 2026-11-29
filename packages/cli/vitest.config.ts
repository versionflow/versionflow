import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Forces chalk to emit ANSI codes even though vitest isn't a TTY
    env: { FORCE_COLOR: '1' },
  },
});

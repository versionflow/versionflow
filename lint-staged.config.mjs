export default {
  '*.{ts,tsx}': () =>
    'pnpm exec turbo lint -- --max-warnings=0 --no-warn-ignored --fix',
  '**/*': ['pnpm run prettier:fix'],
};

export type ReleaseInputs = {
  mode: 'plan' | 'apply';
  token: string | undefined;
  outputRepository: string;
  sourceDirectory: string;
  packageDirectory: string;
};

import type {
  CommonProblem,
  FlowState,
  VersionflowConfig,
} from '@versionflow/config';

/** Why `.versionflow/` could not be loaded: the config is missing, or it or a flow-state file has problems. */
export type ConfigLoadFailure =
  | { configAbsolutePath: string; configNotFound: true }
  | {
      configAbsolutePath: string;
      problems: {
        config: CommonProblem[];
        flowStates: Record<string, CommonProblem[]>;
      };
    };

export type ConfigLoadResult =
  | { config: VersionflowConfig; flowStates: Record<string, FlowState> }
  | ConfigLoadFailure;

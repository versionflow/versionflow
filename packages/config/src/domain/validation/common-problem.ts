export type ProblemLocation =
  | { kind: 'json'; value: string }
  | { kind: 'file'; value: string };

export type CommonProblem = {
  message: string;
  location?: ProblemLocation;
};

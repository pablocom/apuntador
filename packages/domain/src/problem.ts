export type Severity = "error" | "warning";

export type ProblemCode =
  | "not-yaml"
  | "not-a-story"
  | "not-its-library-id"
  | "unsupported-format"
  | "missing"
  | "wrong-type"
  | "unknown-key"
  | "bad-id"
  | "blank"
  | "no-way-out"
  | "several-ways-out"
  | "silent-beat"
  | "direction-in-text"
  | "no-options"
  | "duplicate-option"
  | "every-option-locked"
  | "timer-incomplete"
  | "timeout-option-can-lock"
  | "last-route-conditional"
  | "route-after-the-last"
  | "meter-bounds"
  | "voice-description-length"
  | "several-narrators"
  | "bad-condition"
  | "bad-effect"
  | "unknown-beat"
  | "unknown-role"
  | "unknown-flag"
  | "unknown-meter"
  | "unknown-option"
  | "endless-loop"
  | "unreachable-beat"
  | "no-ending"
  | "no-way-to-an-ending"
  | "option-never-unlocks"
  | "line-never-said"
  | "route-never-taken"
  | "flag-never-set"
  | "flag-never-read"
  | "meter-never-moves"
  | "meter-never-read"
  | "decision-changes-nothing"
  | "role-never-speaks"
  | "too-many-memories";

export type Problem = {
  readonly severity: Severity;
  readonly code: ProblemCode;
  readonly at: string;
  readonly message: string;
  readonly hint?: string;
};

export function isError(problem: Problem): boolean {
  return problem.severity === "error";
}

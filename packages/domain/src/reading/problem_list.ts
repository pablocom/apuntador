import type { Problem, ProblemCode } from "../problem.ts";

export class ProblemList {
  readonly #problems: Problem[] = [];

  error(code: ProblemCode, at: string, message: string, hint?: string): void {
    this.#add("error", code, at, message, hint);
  }

  warning(code: ProblemCode, at: string, message: string, hint?: string): void {
    this.#add("warning", code, at, message, hint);
  }

  get hasErrors(): boolean {
    return this.#problems.some((problem) => problem.severity === "error");
  }

  get all(): readonly Problem[] {
    return [...this.#problems];
  }

  #add(
    severity: Problem["severity"],
    code: ProblemCode,
    at: string,
    message: string,
    hint?: string,
  ) {
    this.#problems.push(
      hint === undefined ? { severity, code, at, message } : { severity, code, at, message, hint },
    );
  }
}

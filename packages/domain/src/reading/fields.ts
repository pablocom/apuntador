import type { ProblemList } from "./problem_list.ts";
import { listedWithAnd, nearest, quoted, whatItIs } from "./wording.ts";

export type Kind = { readonly called: string; readonly keys: readonly string[] };

const ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

export function isMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isId(value: string): boolean {
  return ID.test(value);
}

export function reportBadId(id: string, at: string, problems: ProblemList): void {
  problems.error(
    "bad-id",
    at,
    `${quoted(id)} can't be an id.`,
    `An id is lowercase letters, digits and hyphens, starting with a letter, like ${quoted(idMadeFrom(id))}.`,
  );
}

function idMadeFrom(text: string): string {
  const made = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^[^a-z]+|-+$/g, "");
  return isId(made) ? made : "the-ward";
}

export function join(at: string, key: string): string {
  return at === "" ? key : `${at}.${key}`;
}

export class Fields {
  readonly #record: Record<string, unknown>;
  readonly #at: string;
  readonly #problems: ProblemList;

  private constructor(record: Record<string, unknown>, at: string, problems: ProblemList) {
    this.#record = record;
    this.#at = at;
    this.#problems = problems;
  }

  static of(value: unknown, at: string, kind: Kind, problems: ProblemList): Fields | undefined {
    if (!isMapping(value)) {
      problems.error(
        "wrong-type",
        at,
        `${kind.called} is a mapping, but this is ${whatItIs(value)}.`,
      );
      return undefined;
    }
    for (const key of Object.keys(value)) {
      if (!kind.keys.includes(key)) reportUnknownKey(key, at, kind, problems);
    }
    return new Fields(value, at, problems);
  }

  get path(): string {
    return this.#at;
  }

  at(key: string): string {
    return join(this.#at, key);
  }

  has(key: string): boolean {
    return this.#record[key] !== undefined && this.#record[key] !== null;
  }

  value(key: string): unknown {
    return this.#record[key];
  }

  required(key: string, takes: string): unknown {
    if (this.has(key)) return this.#record[key];
    this.#problems.error("missing", this.at(key), `${quoted(key)} is missing. It takes ${takes}.`);
    return undefined;
  }

  text(key: string, takes = "text"): string | undefined {
    const value = this.required(key, takes);
    return value === undefined ? undefined : this.#asText(key, value, takes);
  }

  optionalText(key: string): string | undefined {
    return this.has(key) ? this.#asText(key, this.#record[key], "text") : undefined;
  }

  id(key: string): string | undefined {
    const value = this.text(key, "an id");
    if (value === undefined) return undefined;
    if (isId(value)) return value;
    reportBadId(value, this.at(key), this.#problems);
    return undefined;
  }

  wholeNumber(key: string, takes = "a whole number"): number | undefined {
    const value = this.required(key, takes);
    if (value === undefined) return undefined;
    if (typeof value === "number" && Number.isInteger(value)) return value;
    this.#wrongType(key, takes, value);
    return undefined;
  }

  wholeNumberAboveZero(key: string): number | undefined {
    const takes = "a whole number above zero";
    const value = this.wholeNumber(key, takes);
    if (value === undefined || value > 0) return value;
    this.#problems.error(
      "wrong-type",
      this.at(key),
      `${quoted(key)} takes ${takes}, but this is ${value}.`,
    );
    return undefined;
  }

  optionalYesOrNo(key: string): boolean | undefined {
    if (!this.has(key)) return undefined;
    const value = this.#record[key];
    if (typeof value === "boolean") return value;
    this.#wrongType(key, "true or false", value);
    return undefined;
  }

  list(key: string, takes: string): readonly unknown[] | undefined {
    const value = this.required(key, takes);
    return value === undefined ? undefined : this.#asList(key, value, takes);
  }

  optionalList(key: string, takes: string): readonly unknown[] | undefined {
    return this.has(key) ? this.#asList(key, this.#record[key], takes) : [];
  }

  mapping(key: string, takes: string): Record<string, unknown> | undefined {
    const value = this.required(key, takes);
    return value === undefined ? undefined : this.#asMapping(key, value, takes);
  }

  optionalMapping(key: string, takes: string): Record<string, unknown> | undefined {
    return this.has(key) ? this.#asMapping(key, this.#record[key], takes) : {};
  }

  #asText(key: string, value: unknown, takes: string): string | undefined {
    if (typeof value !== "string") {
      this.#wrongType(key, takes, value);
      return undefined;
    }
    if (value.trim() === "") {
      this.#problems.error("blank", this.at(key), `${quoted(key)} is blank.`);
      return undefined;
    }
    return value.trim();
  }

  #asList(key: string, value: unknown, takes: string): readonly unknown[] | undefined {
    if (Array.isArray(value)) return value;
    this.#wrongType(key, takes, value);
    return undefined;
  }

  #asMapping(key: string, value: unknown, takes: string): Record<string, unknown> | undefined {
    if (isMapping(value)) return value;
    this.#wrongType(key, takes, value);
    return undefined;
  }

  #wrongType(key: string, takes: string, value: unknown): void {
    this.#problems.error(
      "wrong-type",
      this.at(key),
      `${quoted(key)} takes ${takes}, but this is ${whatItIs(value)}.`,
    );
  }
}

function reportUnknownKey(key: string, at: string, kind: Kind, problems: ProblemList): void {
  const near = nearest(key, kind.keys);
  const takes = `${kind.called} takes ${listedWithAnd(kind.keys)}.`;
  problems.error(
    "unknown-key",
    join(at, key),
    `${kind.called} has no ${quoted(key)}.`,
    near === undefined ? takes : `Did you mean ${quoted(near)}? ${takes}`,
  );
}

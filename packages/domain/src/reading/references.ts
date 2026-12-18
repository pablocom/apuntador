import type { Condition } from "../condition.ts";
import type { Effect } from "../effect.ts";
import type { Beat, Decision, StoryParts } from "../story.ts";
import type { ProblemList } from "./problem_list.ts";
import { listed, nearest, quoted } from "./wording.ts";

export function checkReferences(story: StoryParts, problems: ProblemList): void {
  new References(story, problems).check();
}

class References {
  readonly #story: StoryParts;
  readonly #problems: ProblemList;
  readonly #beats: readonly string[];
  readonly #roles: readonly string[];
  readonly #flags: readonly string[];
  readonly #meters: readonly string[];

  constructor(story: StoryParts, problems: ProblemList) {
    this.#story = story;
    this.#problems = problems;
    this.#beats = story.beats.map((beat) => beat.id);
    this.#roles = story.cast.map((role) => role.id);
    this.#flags = story.flags.map((flag) => flag.id);
    this.#meters = story.meters.map((meter) => meter.id);
  }

  check(): void {
    this.#checkBeat(this.#story.openingBeat, "opens_with");
    for (const beat of this.#story.beats) this.#checkWhatABeatRefersTo(beat);
  }

  #checkWhatABeatRefersTo(beat: Beat): void {
    const at = `beats.${beat.id}`;
    beat.lines.forEach((line, index) => {
      this.#checkRole(line.role, `${at}.lines[${index}].role`);
      if (line.condition !== undefined) {
        this.#checkCondition(line.condition, `${at}.lines[${index}].when`);
      }
    });
    switch (beat.exit.kind) {
      case "continuation":
        this.#checkBeat(beat.exit.goesTo, `${at}.goes_to`);
        break;
      case "routes": {
        const routes = beat.exit.routes;
        routes.forEach((route, index) => {
          this.#checkCondition(route.condition, `${at}.routes[${index}].when`);
          this.#checkBeat(route.goesTo, `${at}.routes[${index}].goes_to`);
        });
        this.#checkBeat(beat.exit.otherwise, `${at}.routes[${routes.length}].goes_to`);
        break;
      }
      case "decision":
        this.#checkDecision(beat.exit.decision, `${at}.decision`);
        break;
      case "ending":
        break;
    }
  }

  #checkDecision(decision: Decision, at: string): void {
    decision.options.forEach((option, index) => {
      const optionAt = `${at}.options[${index}]`;
      if (option.requirement !== undefined) {
        this.#checkCondition(option.requirement, `${optionAt}.requires`);
      }
      option.effects.forEach((effect, effectIndex) => {
        this.#checkEffect(effect, `${optionAt}.effects[${effectIndex}]`);
      });
      this.#checkBeat(option.goesTo, `${optionAt}.goes_to`);
    });
    const options = decision.options.map((option) => option.id);
    const timeoutOption = decision.timer?.timeoutOption;
    if (timeoutOption !== undefined && !options.includes(timeoutOption)) {
      this.#problems.error(
        "unknown-option",
        `${at}.on_timeout`,
        `This decision has no option ${quoted(timeoutOption)}.`,
        nearestOrAll(timeoutOption, options, "options"),
      );
    }
  }

  #checkCondition(condition: Condition, at: string): void {
    switch (condition.kind) {
      case "flag-is-set":
        this.#checkFlag(condition.flag, `${at}.flag`);
        break;
      case "meter-at-least":
      case "meter-at-most":
        this.#checkMeter(condition.meter, `${at}.meter`);
        break;
      case "not":
        this.#checkCondition(condition.condition, `${at}.not`);
        break;
      case "all":
      case "any":
        condition.conditions.forEach((inner, index) => {
          this.#checkCondition(inner, `${at}.${condition.kind}[${index}]`);
        });
        break;
    }
  }

  #checkEffect(effect: Effect, at: string): void {
    switch (effect.kind) {
      case "set-flag":
        this.#checkFlag(effect.flag, `${at}.set`);
        break;
      case "clear-flag":
        this.#checkFlag(effect.flag, `${at}.clear`);
        break;
      case "raise-meter":
        this.#checkMeter(effect.meter, `${at}.raise`);
        break;
      case "lower-meter":
        this.#checkMeter(effect.meter, `${at}.lower`);
        break;
    }
  }

  #checkBeat(beat: string, at: string): void {
    if (this.#beats.includes(beat)) return;
    this.#problems.error(
      "unknown-beat",
      at,
      `There is no beat ${quoted(beat)}.`,
      nearestOrAll(beat, this.#beats, "beats"),
    );
  }

  #checkRole(role: string, at: string): void {
    if (this.#roles.includes(role)) return;
    this.#problems.error(
      "unknown-role",
      at,
      `There is no role ${quoted(role)} in the cast.`,
      nearestOrAll(role, this.#roles, "roles"),
    );
  }

  #checkFlag(flag: string, at: string): void {
    if (this.#flags.includes(flag)) return;
    this.#problems.error(
      "unknown-flag",
      at,
      `There is no flag ${quoted(flag)}.`,
      nearestOrHowToDeclare(flag, this.#flags, "flags"),
    );
  }

  #checkMeter(meter: string, at: string): void {
    if (this.#meters.includes(meter)) return;
    this.#problems.error(
      "unknown-meter",
      at,
      `There is no meter ${quoted(meter)}.`,
      nearestOrHowToDeclare(meter, this.#meters, "meters"),
    );
  }
}

function nearestOrAll(wanted: string, known: readonly string[], called: string): string {
  const near = nearest(wanted, known);
  return near === undefined
    ? `The ${called} are: ${listed(known)}.`
    : `Did you mean ${quoted(near)}?`;
}

function nearestOrHowToDeclare(wanted: string, known: readonly string[], called: string): string {
  if (known.length > 0) return nearestOrAll(wanted, known, called);
  return `The story has no ${called} yet. Declare ${quoted(wanted)} under ${quoted(called)}.`;
}

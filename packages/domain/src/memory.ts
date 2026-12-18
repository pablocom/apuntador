import type { Condition } from "./condition.ts";
import type { Effect } from "./effect.ts";
import type { Meter } from "./story.ts";

type Remembered = { readonly meters: readonly Meter[] };

export class Memory {
  readonly flagsSet: readonly string[];
  readonly levels: Readonly<Record<string, number>>;
  readonly #meters: readonly Meter[];

  private constructor(
    meters: readonly Meter[],
    flagsSet: readonly string[],
    levels: Readonly<Record<string, number>>,
  ) {
    this.#meters = meters;
    this.flagsSet = flagsSet;
    this.levels = levels;
  }

  static atTheOpeningOf(story: Remembered): Memory {
    const levels = Object.fromEntries(story.meters.map((meter) => [meter.id, meter.startsAt]));
    return new Memory(story.meters, [], levels);
  }

  get key(): string {
    return JSON.stringify([[...this.flagsSet].sort(), this.levels]);
  }

  isSet(flag: string): boolean {
    return this.flagsSet.includes(flag);
  }

  level(meter: string): number {
    const level = this.levels[meter];
    if (level === undefined) throw new Error(`The story has no meter \`${meter}\`.`);
    return level;
  }

  holds(condition: Condition): boolean {
    switch (condition.kind) {
      case "flag-is-set":
        return this.isSet(condition.flag);
      case "meter-at-least":
        return this.level(condition.meter) >= condition.level;
      case "meter-at-most":
        return this.level(condition.meter) <= condition.level;
      case "not":
        return !this.holds(condition.condition);
      case "all":
        return condition.conditions.every((inner) => this.holds(inner));
      case "any":
        return condition.conditions.some((inner) => this.holds(inner));
    }
  }

  after(effects: readonly Effect[]): Memory {
    return effects.reduce((memory: Memory, effect) => memory.#afterOne(effect), this);
  }

  #afterOne(effect: Effect): Memory {
    switch (effect.kind) {
      case "set-flag":
        return this.isSet(effect.flag) ? this : this.#withFlags([...this.flagsSet, effect.flag]);
      case "clear-flag":
        return this.#withFlags(this.flagsSet.filter((flag) => flag !== effect.flag));
      case "raise-meter":
        return this.#withLevel(effect.meter, this.level(effect.meter) + effect.by);
      case "lower-meter":
        return this.#withLevel(effect.meter, this.level(effect.meter) - effect.by);
    }
  }

  #withFlags(flagsSet: readonly string[]): Memory {
    return new Memory(this.#meters, flagsSet, this.levels);
  }

  #withLevel(meterId: string, level: number): Memory {
    const meter = this.#meters.find((candidate) => candidate.id === meterId);
    if (meter === undefined) throw new Error(`The story has no meter \`${meterId}\`.`);
    const withinBounds = Math.min(meter.max, Math.max(meter.min, level));
    return new Memory(this.#meters, this.flagsSet, { ...this.levels, [meterId]: withinBounds });
  }
}

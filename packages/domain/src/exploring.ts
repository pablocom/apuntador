import { type Arrival, arriveAt } from "./arrival.ts";
import { Memory } from "./memory.ts";
import type { Story } from "./story.ts";

export const MOST_MEMORIES_EXPLORED = 50_000;

export type WayThere = { readonly picks: readonly string[]; readonly spokenCharacters: number };

export type Exploration = {
  readonly isComplete: boolean;
  readonly beatsReached: ReadonlySet<string>;
  readonly linesSaid: ReadonlySet<string>;
  readonly optionsUnlocked: ReadonlySet<string>;
  readonly routesTaken: ReadonlySet<string>;
  readonly rounds: readonly (readonly string[])[];
  readonly trappedBeats: ReadonlySet<string>;
  readonly shortestWaysToEndings: ReadonlyMap<string, WayThere>;
};

export function lineKey(beat: string, index: number): string {
  return `${beat}#${index}`;
}

export function optionKey(beat: string, option: string): string {
  return `${beat}#${option}`;
}

export function routeKey(beat: string, index: number): string {
  return `${beat}#${index}`;
}

type CameFrom = { readonly stop: number; readonly option: string };

type Stop = {
  readonly beat: string;
  readonly memory: Memory;
  readonly cameFrom: CameFrom | undefined;
  readonly spokenCharacters: number;
  readonly leadsOnTo: number[];
  canReachAnEnding: boolean;
};

export function explore(story: Story): Exploration {
  return new Explorer(story).explore();
}

class Explorer {
  readonly #story: Story;
  readonly #stops: Stop[] = [];
  readonly #stopsByKey = new Map<string, number>();
  readonly #beatsReached = new Set<string>();
  readonly #linesSaid = new Set<string>();
  readonly #optionsUnlocked = new Set<string>();
  readonly #routesTaken = new Set<string>();
  readonly #rounds = new Map<string, readonly string[]>();
  readonly #shortestWaysToEndings = new Map<string, WayThere>();
  #isComplete = true;

  constructor(story: Story) {
    this.#story = story;
  }

  explore(): Exploration {
    const atTheOpening = Memory.atTheOpeningOf(this.#story);
    this.#arrive(this.#story.openingBeat, atTheOpening, undefined, 0);
    for (let next = 0; next < this.#stops.length; next++) this.#pickEveryOptionAt(next);
    this.#markTheStopsThatCanReachAnEnding();

    const trapped = this.#stops.filter((stop) => !stop.canReachAnEnding).map((stop) => stop.beat);
    return {
      isComplete: this.#isComplete,
      beatsReached: this.#beatsReached,
      linesSaid: this.#linesSaid,
      optionsUnlocked: this.#optionsUnlocked,
      routesTaken: this.#routesTaken,
      rounds: [...this.#rounds.values()],
      trappedBeats: new Set(trapped),
      shortestWaysToEndings: this.#shortestWaysToEndings,
    };
  }

  #pickEveryOptionAt(stopIndex: number): void {
    const stop = this.#stops[stopIndex];
    const exit = stop === undefined ? undefined : this.#story.beat(stop.beat)?.exit;
    if (stop === undefined || exit?.kind !== "decision") return;

    for (const option of exit.decision.options) {
      if (option.requirement !== undefined && !stop.memory.holds(option.requirement)) continue;
      this.#optionsUnlocked.add(optionKey(stop.beat, option.id));
      const cameFrom = { stop: stopIndex, option: option.id };
      const memory = stop.memory.after(option.effects);
      const reached = this.#arrive(option.goesTo, memory, cameFrom, stop.spokenCharacters);
      if (reached === "an-ending") stop.canReachAnEnding = true;
      else if (reached !== "nowhere") stop.leadsOnTo.push(reached);
    }
  }

  #arrive(
    beat: string,
    memory: Memory,
    cameFrom: CameFrom | undefined,
    spokenBefore: number,
  ): number | "an-ending" | "nowhere" {
    const arrival = arriveAt(beat, this.#story, memory);
    this.#noteWhatWasPassed(arrival, memory);
    if (arrival.kind === "endless-loop") {
      this.#rounds.set([...arrival.round].sort().join(" "), arrival.round);
      return "nowhere";
    }
    const spokenCharacters = arrival.moment.lines.reduce(
      (characters, line) => characters + line.text.length + (line.delivery?.length ?? 0),
      spokenBefore,
    );
    const leadsTo = arrival.moment.leadsTo;
    if (leadsTo.kind === "ending") {
      if (!this.#shortestWaysToEndings.has(leadsTo.beat)) {
        const picks = this.#picksThatLeadThrough(cameFrom);
        this.#shortestWaysToEndings.set(leadsTo.beat, { picks, spokenCharacters });
      }
      return "an-ending";
    }
    return this.#stopAt(leadsTo.beat, memory, cameFrom, spokenCharacters);
  }

  #picksThatLeadThrough(lastPick: CameFrom | undefined): string[] {
    const picks: string[] = [];
    for (let pick = lastPick; pick !== undefined; pick = this.#stops[pick.stop]?.cameFrom) {
      picks.unshift(pick.option);
    }
    return picks;
  }

  #stopAt(
    beat: string,
    memory: Memory,
    cameFrom: CameFrom | undefined,
    spokenCharacters: number,
  ): number | "nowhere" {
    const key = `${beat} ${memory.key}`;
    const known = this.#stopsByKey.get(key);
    if (known !== undefined) return known;
    if (this.#stops.length >= MOST_MEMORIES_EXPLORED) {
      this.#isComplete = false;
      return "nowhere";
    }
    this.#stops.push({
      beat,
      memory,
      cameFrom,
      spokenCharacters,
      leadsOnTo: [],
      canReachAnEnding: false,
    });
    this.#stopsByKey.set(key, this.#stops.length - 1);
    return this.#stops.length - 1;
  }

  #noteWhatWasPassed(arrival: Arrival, memory: Memory): void {
    for (const beatId of arrival.beatsPassed) {
      this.#beatsReached.add(beatId);
      const exit = this.#story.beat(beatId)?.exit;
      if (exit?.kind !== "routes") continue;
      const taken = exit.routes.findIndex((route) => memory.holds(route.condition));
      if (taken >= 0) this.#routesTaken.add(routeKey(beatId, taken));
    }
    if (arrival.kind !== "moment") return;
    for (const line of arrival.moment.lines) this.#linesSaid.add(lineKey(line.beat, line.index));
  }

  #markTheStopsThatCanReachAnEnding(): void {
    const ledToBy = this.#stops.map((): number[] => []);
    this.#stops.forEach((stop, index) => {
      for (const next of stop.leadsOnTo) ledToBy[next]?.push(index);
    });
    const toSpreadFrom = this.#stops.flatMap((stop, index) =>
      stop.canReachAnEnding ? [index] : [],
    );
    while (toSpreadFrom.length > 0) {
      const reaching = toSpreadFrom.pop();
      if (reaching === undefined) break;
      for (const before of ledToBy[reaching] ?? []) {
        const stop = this.#stops[before];
        if (stop === undefined || stop.canReachAnEnding) continue;
        stop.canReachAnEnding = true;
        toSpreadFrom.push(before);
      }
    }
  }
}

import type { Condition } from "./condition.ts";
import type { Effect } from "./effect.ts";

export type Role = {
  readonly id: string;
  readonly name: string;
  readonly voiceDescription: string;
  readonly isNarrator: boolean;
};

export type Flag = { readonly id: string; readonly label: string };

export type Meter = {
  readonly id: string;
  readonly label: string;
  readonly startsAt: number;
  readonly min: number;
  readonly max: number;
};

export type Line = {
  readonly role: string;
  readonly text: string;
  readonly delivery?: string;
  readonly condition?: Condition;
};

export type Option = {
  readonly id: string;
  readonly label: string;
  readonly requirement?: Condition;
  readonly effects: readonly Effect[];
  readonly goesTo: string;
};

export type Timer = { readonly seconds: number; readonly timeoutOption: string };

export type Decision = { readonly options: readonly Option[]; readonly timer?: Timer };

export type Route = { readonly condition: Condition; readonly goesTo: string };

export type Ending = { readonly title: string };

export type Exit =
  | { readonly kind: "decision"; readonly decision: Decision }
  | { readonly kind: "continuation"; readonly goesTo: string }
  | { readonly kind: "routes"; readonly routes: readonly Route[]; readonly otherwise: string }
  | { readonly kind: "ending"; readonly ending: Ending };

export type Beat = {
  readonly id: string;
  readonly lines: readonly Line[];
  readonly exit: Exit;
};

export type StoryParts = {
  readonly id: string;
  readonly title: string;
  readonly language: string;
  readonly synopsis: string;
  readonly cast: readonly Role[];
  readonly flags: readonly Flag[];
  readonly meters: readonly Meter[];
  readonly openingBeat: string;
  readonly beats: readonly Beat[];
};

export class Story {
  readonly id: string;
  readonly title: string;
  readonly language: string;
  readonly synopsis: string;
  readonly cast: readonly Role[];
  readonly flags: readonly Flag[];
  readonly meters: readonly Meter[];
  readonly openingBeat: string;
  readonly beats: readonly Beat[];
  readonly #beatsById: ReadonlyMap<string, Beat>;
  readonly #rolesById: ReadonlyMap<string, Role>;

  constructor(parts: StoryParts) {
    this.id = parts.id;
    this.title = parts.title;
    this.language = parts.language;
    this.synopsis = parts.synopsis;
    this.cast = parts.cast;
    this.flags = parts.flags;
    this.meters = parts.meters;
    this.openingBeat = parts.openingBeat;
    this.beats = parts.beats;
    this.#beatsById = new Map(parts.beats.map((beat) => [beat.id, beat]));
    this.#rolesById = new Map(parts.cast.map((role) => [role.id, role]));
  }

  beat(id: string): Beat | undefined {
    return this.#beatsById.get(id);
  }

  role(id: string): Role | undefined {
    return this.#rolesById.get(id);
  }

  line(beatId: string, index: number): Line | undefined {
    return this.beat(beatId)?.lines[index];
  }
}

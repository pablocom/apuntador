import { arriveAt, type Moment } from "./arrival.ts";
import { Memory } from "./memory.ts";
import type { Flag, Meter, Option, Story } from "./story.ts";

export type Consequence =
  | { readonly kind: "flag-set"; readonly flag: Flag }
  | { readonly kind: "flag-cleared"; readonly flag: Flag }
  | {
      readonly kind: "meter-moved";
      readonly meter: Meter;
      readonly from: number;
      readonly to: number;
    };

export type Pick = { readonly beat: string; readonly option: string };

export type Refusal =
  | { readonly reason: "the-story-has-ended" }
  | { readonly reason: "not-offered"; readonly offered: readonly string[] }
  | { readonly reason: "locked" };

export type Picking =
  | { readonly kind: "picked"; readonly playthrough: Playthrough }
  | { readonly kind: "refused"; readonly refusal: Refusal };

type Position = {
  readonly memory: Memory;
  readonly picks: readonly Pick[];
  readonly beatsPassed: readonly string[];
  readonly consequences: readonly Consequence[];
  readonly moment: Moment;
};

export class Playthrough {
  readonly story: Story;
  readonly memory: Memory;
  readonly picks: readonly Pick[];
  readonly beatsPassed: readonly string[];
  readonly consequences: readonly Consequence[];
  readonly moment: Moment;

  private constructor(story: Story, position: Position) {
    this.story = story;
    this.memory = position.memory;
    this.picks = position.picks;
    this.beatsPassed = position.beatsPassed;
    this.consequences = position.consequences;
    this.moment = position.moment;
  }

  static start(story: Story): Playthrough {
    const memory = Memory.atTheOpeningOf(story);
    const arrival = arrivalOfAReadStory(story.openingBeat, story, memory);
    return new Playthrough(story, {
      memory,
      picks: [],
      beatsPassed: arrival.beatsPassed,
      consequences: [],
      moment: arrival.moment,
    });
  }

  pick(optionId: string): Picking {
    const leadsTo = this.moment.leadsTo;
    if (leadsTo.kind === "ending") return refused({ reason: "the-story-has-ended" });

    const offered = leadsTo.options.find((option) => option.id === optionId);
    if (offered === undefined) {
      return refused({
        reason: "not-offered",
        offered: leadsTo.options.map((option) => option.id),
      });
    }
    if (offered.isLocked) return refused({ reason: "locked" });

    const option = this.#option(leadsTo.beat, optionId);
    const memory = this.memory.after(option.effects);
    const arrival = arrivalOfAReadStory(option.goesTo, this.story, memory);
    const playthrough = new Playthrough(this.story, {
      memory,
      picks: [...this.picks, { beat: leadsTo.beat, option: optionId }],
      beatsPassed: [...this.beatsPassed, ...arrival.beatsPassed],
      consequences: consequencesOf(this.memory, memory, this.story),
      moment: arrival.moment,
    });
    return { kind: "picked", playthrough };
  }

  #option(beatId: string, optionId: string): Option {
    const exit = this.story.beat(beatId)?.exit;
    const option =
      exit?.kind === "decision"
        ? exit.decision.options.find((candidate) => candidate.id === optionId)
        : undefined;
    if (option === undefined) {
      throw new Error(`The beat \`${beatId}\` offers no option \`${optionId}\`.`);
    }
    return option;
  }
}

function refused(refusal: Refusal): Picking {
  return { kind: "refused", refusal };
}

function arrivalOfAReadStory(beat: string, story: Story, memory: Memory) {
  const arrival = arriveAt(beat, story, memory);
  // Reading a story explores every memory a playthrough can reach and refuses a story whose
  // beats go round without a decision, so a read story always arrives at a moment.
  if (arrival.kind === "endless-loop") {
    throw new Error(`The beats ${arrival.round.join(", ")} go round without a decision.`);
  }
  return arrival;
}

function consequencesOf(before: Memory, after: Memory, story: Story): Consequence[] {
  const flags = story.flags.flatMap((flag): Consequence[] => {
    if (!before.isSet(flag.id) && after.isSet(flag.id)) return [{ kind: "flag-set", flag }];
    if (before.isSet(flag.id) && !after.isSet(flag.id)) return [{ kind: "flag-cleared", flag }];
    return [];
  });
  const meters = story.meters.flatMap((meter): Consequence[] => {
    const from = before.level(meter.id);
    const to = after.level(meter.id);
    return from === to ? [] : [{ kind: "meter-moved", meter, from, to }];
  });
  return [...flags, ...meters];
}

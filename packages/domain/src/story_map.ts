import { explore } from "./exploring.ts";
import type { Beat, Story } from "./story.ts";

export type MappedBeat = {
  readonly id: string;
  readonly lines: number;
  readonly endsIn: "decision" | "continuation" | "routes" | "ending";
  readonly ending?: string;
};

export type Way = {
  readonly from: string;
  readonly to: string;
  readonly by: "option" | "route" | "continuation";
  readonly option?: { readonly id: string; readonly label: string };
  readonly isConditional: boolean;
};

export type StoryMap = {
  readonly openingBeat: string;
  readonly beats: readonly MappedBeat[];
  readonly ways: readonly Way[];
};

export type WayToAnEnding = {
  readonly beat: string;
  readonly title: string;
  readonly picks: readonly string[];
  readonly spokenCharacters: number;
};

export function mapOf(story: Story): StoryMap {
  return {
    openingBeat: story.openingBeat,
    beats: story.beats.map(mapped),
    ways: story.beats.flatMap(waysOutOf),
  };
}

function mapped(beat: Beat): MappedBeat {
  const common = { id: beat.id, lines: beat.lines.length, endsIn: beat.exit.kind };
  return beat.exit.kind === "ending" ? { ...common, ending: beat.exit.ending.title } : common;
}

function waysOutOf(beat: Beat): Way[] {
  const from = beat.id;
  switch (beat.exit.kind) {
    case "continuation":
      return [{ from, to: beat.exit.goesTo, by: "continuation", isConditional: false }];
    case "routes":
      return [
        ...beat.exit.routes.map((route): Way => ({
          from,
          to: route.goesTo,
          by: "route",
          isConditional: true,
        })),
        { from, to: beat.exit.otherwise, by: "route", isConditional: false },
      ];
    case "decision":
      return beat.exit.decision.options.map((option) => ({
        from,
        to: option.goesTo,
        by: "option",
        option: { id: option.id, label: option.label },
        isConditional: option.requirement !== undefined,
      }));
    case "ending":
      return [];
  }
}

export function shortestWaysToEndings(story: Story): readonly WayToAnEnding[] {
  const ways = explore(story).shortestWaysToEndings;
  return story.beats.flatMap((beat) => {
    const way = ways.get(beat.id);
    if (way === undefined || beat.exit.kind !== "ending") return [];
    return [{ beat: beat.id, title: beat.exit.ending.title, ...way }];
  });
}

export function spokenCharactersOf(story: Story): number {
  return story.beats
    .flatMap((beat) => beat.lines)
    .reduce((characters, line) => characters + line.text.length + (line.delivery?.length ?? 0), 0);
}

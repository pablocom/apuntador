import type { Memory } from "./memory.ts";
import type { Beat, Line, Story, Timer } from "./story.ts";

export type SaidLine = {
  readonly beat: string;
  readonly index: number;
  readonly role: string;
  readonly text: string;
  readonly delivery?: string;
};

export type OfferedOption = {
  readonly id: string;
  readonly label: string;
  readonly isLocked: boolean;
};

export type Moment = {
  readonly lines: readonly SaidLine[];
  readonly leadsTo:
    | {
        readonly kind: "decision";
        readonly beat: string;
        readonly options: readonly OfferedOption[];
        readonly timer?: Timer;
      }
    | { readonly kind: "ending"; readonly beat: string; readonly title: string };
};

export type Arrival =
  | { readonly kind: "moment"; readonly moment: Moment; readonly beatsPassed: readonly string[] }
  | {
      readonly kind: "endless-loop";
      readonly beatsPassed: readonly string[];
      readonly round: readonly string[];
    };

type Beats = Pick<Story, "beat">;

export function arriveAt(beatId: string, story: Beats, memory: Memory): Arrival {
  const lines: SaidLine[] = [];
  const beatsPassed: string[] = [];
  let current = beatId;
  while (!beatsPassed.includes(current)) {
    const beat = story.beat(current);
    if (beat === undefined) throw new Error(`The story has no beat \`${current}\`.`);
    beatsPassed.push(current);
    lines.push(...linesSaid(beat, memory));
    const exit = beat.exit;
    switch (exit.kind) {
      case "continuation":
        current = exit.goesTo;
        break;
      case "routes":
        current =
          exit.routes.find((route) => memory.holds(route.condition))?.goesTo ?? exit.otherwise;
        break;
      case "ending": {
        const leadsTo = { kind: "ending", beat: beat.id, title: exit.ending.title } as const;
        return { kind: "moment", moment: { lines, leadsTo }, beatsPassed };
      }
      case "decision": {
        const options = exit.decision.options.map((option) => ({
          id: option.id,
          label: option.label,
          isLocked: option.requirement !== undefined && !memory.holds(option.requirement),
        }));
        const timer = exit.decision.timer;
        const decision = { kind: "decision", beat: beat.id, options } as const;
        const leadsTo = timer === undefined ? decision : { ...decision, timer };
        return { kind: "moment", moment: { lines, leadsTo }, beatsPassed };
      }
    }
  }
  return {
    kind: "endless-loop",
    beatsPassed,
    round: beatsPassed.slice(beatsPassed.indexOf(current)),
  };
}

function linesSaid(beat: Beat, memory: Memory): SaidLine[] {
  return beat.lines.flatMap((line, index) =>
    isSaid(line, memory) ? [said(line, beat.id, index)] : [],
  );
}

function isSaid(line: Line, memory: Memory): boolean {
  return line.condition === undefined || memory.holds(line.condition);
}

function said(line: Line, beat: string, index: number): SaidLine {
  const spoken = { beat, index, role: line.role, text: line.text };
  return line.delivery === undefined ? spoken : { ...spoken, delivery: line.delivery };
}

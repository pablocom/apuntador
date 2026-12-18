import type { Moment } from "./arrival.ts";
import type { Memory } from "./memory.ts";
import { type Consequence, Playthrough, type Refusal } from "./playthrough.ts";
import type { Story } from "./story.ts";

export type Step = {
  readonly picked?: string;
  readonly consequences: readonly Consequence[];
  readonly moment: Moment;
};

export type Walk = {
  readonly steps: readonly Step[];
  readonly memory: Memory;
  readonly refused?: { readonly option: string; readonly refusal: Refusal };
};

export function walk(story: Story, picks: readonly string[]): Walk {
  let playthrough = Playthrough.start(story);
  const steps: Step[] = [{ consequences: [], moment: playthrough.moment }];
  for (const option of picks) {
    const picking = playthrough.pick(option);
    if (picking.kind === "refused") {
      return { steps, memory: playthrough.memory, refused: { option, refusal: picking.refusal } };
    }
    playthrough = picking.playthrough;
    steps.push({
      picked: option,
      consequences: playthrough.consequences,
      moment: playthrough.moment,
    });
  }
  return { steps, memory: playthrough.memory };
}

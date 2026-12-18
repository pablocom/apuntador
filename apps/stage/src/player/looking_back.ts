import { mapOf, type Pick, type Playthrough, type Story } from "@apuntador/domain";

export type BeatLookedBackOn =
  | { readonly kind: "seen"; readonly id: string; readonly ending?: string }
  | { readonly kind: "unseen"; readonly isEnding: boolean };

export function beatsLookedBackOn(playthrough: Playthrough): readonly BeatLookedBackOn[] {
  return mapOf(playthrough.story).beats.map((beat) => {
    const wasPassed = playthrough.beatsPassed.includes(beat.id);
    if (!wasPassed) return { kind: "unseen", isEnding: beat.endsIn === "ending" };
    return beat.ending === undefined
      ? { kind: "seen", id: beat.id }
      : { kind: "seen", id: beat.id, ending: beat.ending };
  });
}

export function picksLookedBackOn(playthrough: Playthrough): readonly string[] {
  return playthrough.picks.map((pick) => labelOf(pick, playthrough.story));
}

function labelOf(pick: Pick, story: Story): string {
  const exit = story.beat(pick.beat)?.exit;
  const options = exit?.kind === "decision" ? exit.decision.options : [];
  return options.find((option) => option.id === pick.option)?.label ?? pick.option;
}

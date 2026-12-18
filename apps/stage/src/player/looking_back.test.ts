import { expect, test } from "bun:test";
import { Playthrough } from "@apuntador/domain";
import { aBeat, anOption, aStory } from "@apuntador/test-data";
import { beatsLookedBackOn, picksLookedBackOn } from "./looking_back.ts";

function aPlaythroughThatCarriedTheOrderOut(): Playthrough {
  const story = aStory()
    .withoutBeats()
    .openingWith("order")
    .withBeat(
      "order",
      aBeat().offering(
        anOption("carry-it-out").labelled("Carry out the order.").goingTo("the-move"),
        anOption("refuse").labelled("“No.”").goingTo("the-refusal"),
      ),
    )
    .withBeat("the-move", aBeat().goingTo("by-the-protocol"))
    .withBeat("by-the-protocol", aBeat().endingAs("By the Protocol"))
    .withBeat("the-refusal", aBeat().goingTo("recalled"))
    .withBeat("recalled", aBeat().endingAs("Recalled"))
    .build();
  const picking = Playthrough.start(story).pick("carry-it-out");
  if (picking.kind === "refused")
    throw new Error("The test's playthrough couldn't pick carry-it-out.");
  return picking.playthrough;
}

test("looking back, the beats a playthrough passed are named and the others are kept blank", () => {
  const playthrough = aPlaythroughThatCarriedTheOrderOut();

  const beats = beatsLookedBackOn(playthrough);

  expect(beats).toEqual([
    { kind: "seen", id: "order" },
    { kind: "seen", id: "the-move" },
    { kind: "seen", id: "by-the-protocol", ending: "By the Protocol" },
    { kind: "unseen", isEnding: false },
    { kind: "unseen", isEnding: true },
  ]);
});

test("looking back, each pick is told by the label the player read", () => {
  const playthrough = aPlaythroughThatCarriedTheOrderOut();

  const picks = picksLookedBackOn(playthrough);

  expect(picks).toEqual(["Carry out the order."]);
});

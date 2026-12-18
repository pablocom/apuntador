import { expect, test } from "bun:test";
import { aBeat, anOption, aStory } from "@apuntador/test-data";
import { walk } from "./walk.ts";

function aStoryWithOneDecision() {
  return aStory()
    .withFlag("stayed", "You stayed.")
    .withBeat(
      "opening",
      aBeat()
        .saying("narrator", "Four.")
        .offering(anOption("stay").labelled("Stay.").setting("stayed").goingTo("dawn")),
    )
    .withBeat(
      "dawn",
      aBeat()
        .saying("narrator", "You stayed.", { when: { flag: "stayed" } })
        .endingAs("Dawn"),
    )
    .build();
}

test("a walk shows the opening moment, then the moment each pick leads to", () => {
  const story = aStoryWithOneDecision();

  const walked = walk(story, ["stay"]);

  expect(walked.steps).toEqual([
    {
      consequences: [],
      moment: {
        lines: [{ beat: "opening", index: 0, role: "narrator", text: "Four." }],
        leadsTo: {
          kind: "decision",
          beat: "opening",
          options: [{ id: "stay", label: "Stay.", isLocked: false }],
        },
      },
    },
    {
      picked: "stay",
      consequences: [{ kind: "flag-set", flag: { id: "stayed", label: "You stayed." } }],
      moment: {
        lines: [{ beat: "dawn", index: 0, role: "narrator", text: "You stayed." }],
        leadsTo: { kind: "ending", beat: "dawn", title: "Dawn" },
      },
    },
  ]);
});

test("a walk ends with the memory its picks left", () => {
  const story = aStoryWithOneDecision();

  const walked = walk(story, ["stay"]);

  expect(walked.memory.flagsSet).toEqual(["stayed"]);
});

test("a walk stops at the first pick the story refuses, and says why", () => {
  const story = aStoryWithOneDecision();

  const walked = walk(story, ["run", "stay"]);

  expect(walked).toMatchObject({
    steps: [{ moment: { leadsTo: { kind: "decision", beat: "opening" } } }],
    refused: { option: "run", refusal: { reason: "not-offered", offered: ["stay"] } },
  });
});

test("a walk that the story takes whole refuses nothing", () => {
  const story = aStoryWithOneDecision();

  const walked = walk(story, ["stay"]);

  expect(walked.refused).toEqual(undefined);
});

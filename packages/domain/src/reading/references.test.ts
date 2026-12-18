import { expect, test } from "bun:test";
import { aBeat, anOption, aStory } from "@apuntador/test-data";
import type { Problem } from "../problem.ts";
import { type Draft, readStory } from "./read_story.ts";

function problemsIn(draft: Draft): readonly Problem[] {
  const reading = readStory(draft);
  return reading.kind === "unreadable" ? reading.problems : reading.warnings;
}

test("a story opens with one of its beats, and a near miss is suggested", () => {
  const draft = aStory().openingWith("openning").draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "unknown-beat",
      at: "opens_with",
      message: "There is no beat `openning`.",
      hint: "Did you mean `opening`?",
    },
  ]);
});

test("a beat goes to a beat that exists, and the beats are listed when none is near", () => {
  const draft = aStory()
    .withBeat("opening", aBeat().goingTo("the-roof"))
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "unknown-beat",
      at: "beats.opening.goes_to",
      message: "There is no beat `the-roof`.",
      hint: "The beats are: `opening`, `dawn`.",
    },
  ]);
});

test("an option goes to a beat that exists", () => {
  const draft = aStory()
    .withBeat("opening", aBeat().offering(anOption("wait").goingTo("down")))
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "unknown-beat",
      at: "beats.opening.decision.options[0].goes_to",
      message: "There is no beat `down`.",
      hint: "Did you mean `dawn`?",
    },
  ]);
});

test("a route goes to a beat that exists", () => {
  const draft = aStory()
    .withBeat("opening", aBeat().routing({ goes_to: "down" }))
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "unknown-beat",
      at: "beats.opening.routes[0].goes_to",
      message: "There is no beat `down`.",
      hint: "Did you mean `dawn`?",
    },
  ]);
});

test("a line is said by a role of the cast", () => {
  const draft = aStory().withBeat("opening", aBeat().saying("nurse", "Go faster.")).draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "unknown-role",
      at: "beats.opening.lines[0].role",
      message: "There is no role `nurse` in the cast.",
      hint: "The roles are: `narrator`.",
    },
  ]);
});

test("a condition asks about a flag the story declares", () => {
  const draft = aStory()
    .withBeat("opening", aBeat().saying("narrator", "You stayed.", { when: { flag: "stayed" } }))
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "unknown-flag",
      at: "beats.opening.lines[0].when.flag",
      message: "There is no flag `stayed`.",
      hint: "The story has no flags yet. Declare `stayed` under `flags`.",
    },
  ]);
});

test("a condition inside another is checked too", () => {
  const draft = aStory()
    .withFlag("stayed")
    .withBeat("opening", aBeat().offering(anOption("stay").setting("stayed").goingTo("dawn")))
    .withBeat(
      "dawn",
      aBeat().saying("narrator", "You stayed.", {
        when: { all: [{ flag: "stayed" }, { not: { meter: "minutes-lost", at_least: 3 } }] },
      }),
    )
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "unknown-meter",
      at: "beats.dawn.lines[0].when.all[1].not.meter",
      message: "There is no meter `minutes-lost`.",
      hint: "The story has no meters yet. Declare `minutes-lost` under `meters`.",
    },
  ]);
});

test("an effect changes a flag the story declares", () => {
  const draft = aStory()
    .withFlag("stayed")
    .withBeat("opening", aBeat().offering(anOption("stay").setting("staid").goingTo("dawn")))
    .withBeat("dawn", aBeat().saying("narrator", "You stayed.", { when: { flag: "stayed" } }))
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "unknown-flag",
      at: "beats.opening.decision.options[0].effects[0].set",
      message: "There is no flag `staid`.",
      hint: "Did you mean `stayed`?",
    },
  ]);
});

test("an effect moves a meter the story declares", () => {
  const draft = aStory()
    .withBeat(
      "opening",
      aBeat().offering(anOption("wait").raising("minutes-lost", 4).goingTo("dawn")),
    )
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "unknown-meter",
      at: "beats.opening.decision.options[0].effects[0].raise",
      message: "There is no meter `minutes-lost`.",
      hint: "The story has no meters yet. Declare `minutes-lost` under `meters`.",
    },
  ]);
});

test("a timed decision picks one of its own options on timeout", () => {
  const draft = aStory()
    .withBeat(
      "opening",
      aBeat().offeringFor(
        10,
        "leave",
        anOption("wait").goingTo("dawn"),
        anOption("stay").goingTo("dawn"),
      ),
    )
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "unknown-option",
      at: "beats.opening.decision.on_timeout",
      message: "This decision has no option `leave`.",
      hint: "The options are: `wait`, `stay`.",
    },
  ]);
});

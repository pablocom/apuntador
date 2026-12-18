import { expect, test } from "bun:test";
import { aBeat, aMeter, anOption, aRole, aStory } from "@apuntador/test-data";
import type { Problem } from "../problem.ts";
import { type Draft, readStory } from "./read_story.ts";

function problemsIn(draft: Draft): readonly Problem[] {
  const reading = readStory(draft);
  return reading.kind === "unreadable" ? reading.problems : reading.warnings;
}

test("a beat nothing goes to is never reached", () => {
  const draft = aStory().withBeat("attic", aBeat().endingAs("Dust")).draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "unreachable-beat",
      at: "beats.attic",
      message: "No playthrough reaches the beat `attic`.",
      hint: "Nothing goes to it. Point an option, a route or a `goes_to` at it, or remove it.",
    },
  ]);
});

test("a beat whose only way in is never taken is never reached", () => {
  const draft = aStory()
    .withFlag("stayed")
    .withBeat(
      "opening",
      aBeat().routing({ when: { flag: "stayed" }, goes_to: "together" }, { goes_to: "dawn" }),
    )
    .withBeat("together", aBeat().endingAs("Together"))
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toContainEqual({
    severity: "error",
    code: "unreachable-beat",
    at: "beats.together",
    message: "No playthrough reaches the beat `together`.",
    hint: "The only way into it is from `opening`, and no playthrough takes it.",
  });
});

test("a story has an ending", () => {
  const draft = aStory()
    .withBeat("opening", aBeat().offering(anOption("again").goingTo("opening")))
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "no-ending",
      at: "beats",
      message: "The story has no ending.",
      hint: "End at least one beat with `ending`.",
    },
  ]);
});

test("beats that go round without a decision never end", () => {
  const draft = aStory()
    .withBeat(
      "opening",
      aBeat().offering(anOption("go-round").goingTo("ward-a"), anOption("leave").goingTo("dawn")),
    )
    .withBeat("ward-a", aBeat().goingTo("ward-b"))
    .withBeat("ward-b", aBeat().goingTo("ward-a"))
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "endless-loop",
      at: "beats.ward-a",
      message: "The beats `ward-a` and `ward-b` go round without a decision or an ending.",
      hint: "Break the round with a decision or an ending.",
    },
  ]);
});

test("a decision no ending can be reached from is a trap", () => {
  const draft = aStory()
    .withBeat(
      "opening",
      aBeat().offering(anOption("go-down").goingTo("cellar"), anOption("leave").goingTo("dawn")),
    )
    .withBeat("cellar", aBeat().offering(anOption("knock").goingTo("cellar")))
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "no-way-to-an-ending",
      at: "beats.cellar",
      message: "Once a playthrough is in the beat `cellar`, it can never reach an ending.",
      hint: "Give one of its options a way on towards an ending.",
    },
  ]);
});

test("an option whose requirement never holds at its decision can never be picked", () => {
  const draft = aStory()
    .withFlag("trusted")
    .withBeat(
      "opening",
      aBeat().offering(
        anOption("ask").requiring({ flag: "trusted" }).goingTo("dawn"),
        anOption("wait").goingTo("ward"),
      ),
    )
    .withBeat("ward", aBeat().offering(anOption("tell").setting("trusted").goingTo("dawn")))
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "option-never-unlocks",
      at: "beats.opening.decision.options[0].requires",
      message: "No playthrough unlocks the option `ask`.",
      hint: "Its requirement never holds when a playthrough gets to this decision.",
    },
  ]);
});

test("a conditional line whose condition never holds in its beat is never said", () => {
  const draft = aStory()
    .withFlag("stayed")
    .withBeat(
      "opening",
      aBeat()
        .saying("narrator", "You stayed.", { when: { flag: "stayed" } })
        .saying("narrator", "It is four.")
        .offering(anOption("stay").setting("stayed").goingTo("dawn")),
    )
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "line-never-said",
      at: "beats.opening.lines[0].when",
      message: "No playthrough says this line.",
      hint: "Its condition never holds when a playthrough gets to this beat.",
    },
  ]);
});

test("a route whose condition never holds in its beat is never taken", () => {
  const draft = aStory()
    .withFlag("stayed")
    .withBeat(
      "opening",
      aBeat().routing({ when: { flag: "stayed" }, goes_to: "together" }, { goes_to: "ward" }),
    )
    .withBeat(
      "ward",
      aBeat().offering(
        anOption("stay").setting("stayed").goingTo("together"),
        anOption("leave").goingTo("alone"),
      ),
    )
    .withBeat("together", aBeat().endingAs("Together"))
    .withBeat("alone", aBeat().endingAs("Alone"))
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "route-never-taken",
      at: "beats.opening.routes[0].when",
      message: "No playthrough takes this route.",
      hint: "Its condition never holds when a playthrough gets to this beat.",
    },
  ]);
});

test("a story a playthrough could be in too many memories of is not checked", () => {
  const draft = aStory()
    .withMeter("ticks", aMeter().between(0, 100000).startingAt(0))
    .withBeat(
      "opening",
      aBeat().offering(
        anOption("count").raising("ticks", 1).goingTo("opening"),
        anOption("stop").goingTo("dawn"),
      ),
    )
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "too-many-memories",
      at: "",
      message:
        "A playthrough of this story can be in more than 50000 different memories, too many to check that each one plays to an ending.",
      hint: "Narrow the bounds of its meters, or use fewer flags.",
    },
  ]);
});

test("a flag nothing sets is a warning", () => {
  const draft = aStory()
    .withFlag("stayed")
    .withBeat(
      "opening",
      aBeat().saying("narrator", "You are alone.", { when: { not: { flag: "stayed" } } }),
    )
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "warning",
      code: "flag-never-set",
      at: "flags.stayed",
      message: "Nothing sets the flag `stayed`.",
      hint: "Set it in an option's `effects`, or remove it.",
    },
  ]);
});

test("a flag nothing reads is a warning", () => {
  const draft = aStory()
    .withFlag("stayed")
    .withBeat("opening", aBeat().offering(anOption("stay").setting("stayed").goingTo("dawn")))
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "warning",
      code: "flag-never-read",
      at: "flags.stayed",
      message: "Nothing reads the flag `stayed`.",
      hint: "Setting it changes nothing. Read it in a `when` or a `requires`, or remove it.",
    },
  ]);
});

test("a meter nothing moves is a warning", () => {
  const draft = aStory()
    .withMeter("minutes-lost", aMeter().between(0, 30).startingAt(0))
    .withBeat(
      "opening",
      aBeat().saying("narrator", "It is early.", { when: { meter: "minutes-lost", at_most: 3 } }),
    )
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "warning",
      code: "meter-never-moves",
      at: "meters.minutes-lost",
      message: "Nothing moves the meter `minutes-lost`.",
      hint: "Raise or lower it in an option's `effects`, or remove it.",
    },
  ]);
});

test("a meter nothing reads is a warning", () => {
  const draft = aStory()
    .withMeter("minutes-lost", aMeter().between(0, 30).startingAt(0))
    .withBeat(
      "opening",
      aBeat().offering(anOption("wait").raising("minutes-lost", 2).goingTo("dawn")),
    )
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "warning",
      code: "meter-never-read",
      at: "meters.minutes-lost",
      message: "Nothing reads the meter `minutes-lost`.",
      hint: "Moving it changes nothing. Read it in a `when` or a `requires`, or remove it.",
    },
  ]);
});

test("a decision whose options all go the same way with no effects is a warning", () => {
  const draft = aStory()
    .withBeat(
      "opening",
      aBeat().offering(anOption("wait").goingTo("dawn"), anOption("leave").goingTo("dawn")),
    )
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "warning",
      code: "decision-changes-nothing",
      at: "beats.opening.decision",
      message: "Whatever is picked in the beat `opening`, the story goes on the same.",
      hint: "Give its options different effects or different beats, so the decision has a consequence.",
    },
  ]);
});

test("a role with no lines is a warning", () => {
  const draft = aStory().withRole("maite", aRole().named("Maite")).draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "warning",
      code: "role-never-speaks",
      at: "cast.maite",
      message: "The role `maite` has no lines.",
      hint: "A voice would be cast for nothing. Give it a line, or remove it.",
    },
  ]);
});

test("a draft with warnings alone still reads as a story", () => {
  const draft = aStory().withId("night-shift").withRole("maite", aRole().named("Maite")).draft();

  const reading = readStory(draft);

  expect(reading).toMatchObject({ kind: "readable", story: { id: "night-shift" } });
});

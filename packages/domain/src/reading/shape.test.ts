import { expect, test } from "bun:test";
import { aBeat, aMeter, anOption, aRole, aStory } from "@apuntador/test-data";
import type { Problem } from "../problem.ts";
import { type Draft, readStory } from "./read_story.ts";

function problemsIn(draft: Draft): readonly Problem[] {
  const reading = readStory(draft);
  return reading.kind === "unreadable" ? reading.problems : reading.warnings;
}

test("a draft that follows the format reads as a story", () => {
  const draft = aStory().withId("night-shift").titled("Night Shift").draft();

  const reading = readStory(draft);

  expect(reading).toMatchObject({
    kind: "readable",
    story: { id: "night-shift", title: "Night Shift" },
    warnings: [],
  });
});

test("a story keeps its beats, their lines and how each one ends", () => {
  const draft = aStory()
    .withRole("maite", aRole().named("Maite"))
    .withFlag("stayed", "You stayed.")
    .withBeat(
      "opening",
      aBeat()
        .saying("maite", "Go faster.", { delivery: "not looking up" })
        .offering(anOption("stay").labelled("Stay.").setting("stayed").goingTo("dawn")),
    )
    .withBeat(
      "dawn",
      aBeat()
        .saying("narrator", "You stayed.", { when: { flag: "stayed" } })
        .endingAs("Dawn"),
    )
    .draft();

  const reading = readStory(draft);

  expect(reading).toMatchObject({
    kind: "readable",
    story: {
      openingBeat: "opening",
      beats: [
        {
          id: "opening",
          lines: [{ role: "maite", text: "Go faster.", delivery: "not looking up" }],
          exit: {
            kind: "decision",
            decision: {
              options: [
                {
                  id: "stay",
                  label: "Stay.",
                  effects: [{ kind: "set-flag", flag: "stayed" }],
                  goesTo: "dawn",
                },
              ],
            },
          },
        },
        {
          id: "dawn",
          lines: [
            {
              role: "narrator",
              text: "You stayed.",
              condition: { kind: "flag-is-set", flag: "stayed" },
            },
          ],
          exit: { kind: "ending", ending: { title: "Dawn" } },
        },
      ],
    },
  });
});

test("a draft that is not a mapping is not a story", () => {
  const draft = ["a", "list"];

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "not-a-story",
      at: "",
      message:
        "A story is a mapping of keys like `title`, `cast` and `beats`, but this draft is a list.",
      hint: "Start from the example in the format guide.",
    },
  ]);
});

test("a story says which format it follows", () => {
  const draft = aStory().without("format").draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "missing",
      at: "format",
      message: "`format` is missing. It takes the number 1.",
    },
  ]);
});

test("a format this version does not read is refused", () => {
  const draft = aStory().with("format", 2).draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "unsupported-format",
      at: "format",
      message: "This version reads format 1, but the draft says 2.",
    },
  ]);
});

test("a missing part is reported with what it takes", () => {
  const draft = aStory().without("title").draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "missing",
      at: "title",
      message: "`title` is missing. It takes text.",
    },
  ]);
});

test("a part of the wrong type is reported with what it takes and what it is", () => {
  const draft = aStory().with("title", 7).draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "wrong-type",
      at: "title",
      message: "`title` takes text, but this is a number.",
    },
  ]);
});

test("a key the format does not have is reported with the nearest one it has", () => {
  const draft = aStory()
    .withBeat(
      "opening",
      aBeat().withoutAWayOut().with("goto", "opening").with("ending", { title: "The end" }),
    )
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "unknown-key",
      at: "beats.opening.goto",
      message: "A beat has no `goto`.",
      hint: "Did you mean `goes_to`? A beat takes `lines`, `decision`, `goes_to`, `routes` and `ending`.",
    },
  ]);
});

test("an id is lowercase letters, digits and hyphens", () => {
  const draft = aStory().withBeat("Dawn Breaks", aBeat()).draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "bad-id",
      at: "beats.Dawn Breaks",
      message: "`Dawn Breaks` can't be an id.",
      hint: "An id is lowercase letters, digits and hyphens, starting with a letter, like `dawn-breaks`.",
    },
  ]);
});

test("a beat with no way out is reported", () => {
  const draft = aStory().withBeat("opening", aBeat().withoutAWayOut()).draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "no-way-out",
      at: "beats.opening",
      message: "The beat `opening` has no way out.",
      hint: "Give it one of `decision`, `goes_to`, `routes` or `ending`.",
    },
  ]);
});

test("a beat with several ways out is reported", () => {
  const draft = aStory()
    .withBeat("opening", aBeat().endingAs("The end").with("goes_to", "opening"))
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "several-ways-out",
      at: "beats.opening",
      message: "The beat `opening` has several ways out: `goes_to` and `ending`.",
      hint: "Keep one of them.",
    },
  ]);
});

test("a beat that ends in a decision or an ending has lines", () => {
  const draft = aStory().withBeat("opening", aBeat().withoutLines().endingAs("The end")).draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "silent-beat",
      at: "beats.opening.lines",
      message: "The beat `opening` has no lines.",
      hint: "Only a beat that ends in `routes` goes without lines.",
    },
  ]);
});

test("a line's text is not blank", () => {
  const draft = aStory().withBeat("opening", aBeat().saying("narrator", "   ")).draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "blank",
      at: "beats.opening.lines[0].text",
      message: "`text` is blank.",
    },
  ]);
});

test("a direction in brackets belongs in the delivery, not in the text", () => {
  const draft = aStory()
    .withBeat("opening", aBeat().saying("narrator", "[sighs] It is four in the morning."))
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "direction-in-text",
      at: "beats.opening.lines[0].text",
      message: "The text holds a direction in brackets: `[sighs]`.",
      hint: "A voice would act on it or read it aloud. Move it to the line's `delivery`, without the brackets.",
    },
  ]);
});

test("a decision offers at least one option", () => {
  const draft = aStory().withBeat("opening", aBeat().offering()).draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "no-options",
      at: "beats.opening.decision.options",
      message: "This decision offers no options.",
    },
  ]);
});

test("the options of a decision have ids of their own", () => {
  const draft = aStory()
    .withBeat(
      "opening",
      aBeat().offering(anOption("wait").goingTo("dawn"), anOption("wait").goingTo("dawn")),
    )
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "duplicate-option",
      at: "beats.opening.decision.options[1].id",
      message: "This decision already has an option `wait`.",
    },
  ]);
});

test("a decision keeps one option that needs nothing", () => {
  const draft = aStory()
    .withFlag("trusted")
    .withBeat(
      "opening",
      aBeat().offering(anOption("ask").requiring({ flag: "trusted" }).goingTo("dawn")),
    )
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "every-option-locked",
      at: "beats.opening.decision.options",
      message:
        "Every option of this decision has a requirement, so a player could be left with nothing to pick.",
      hint: "Leave at least one option without `requires`.",
    },
  ]);
});

test("a timed decision says how long it waits and what it picks then", () => {
  const draft = aStory()
    .withBeat(
      "opening",
      aBeat()
        .offering(anOption("wait").goingTo("dawn"))
        .with("decision", {
          seconds: 10,
          options: [anOption("wait").goingTo("dawn").draft()],
        }),
    )
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "timer-incomplete",
      at: "beats.opening.decision",
      message:
        "A timed decision takes both `seconds` and `on_timeout`, but this one has only `seconds`.",
    },
  ]);
});

test("the option picked on timeout is never locked", () => {
  const draft = aStory()
    .withFlag("trusted")
    .withBeat(
      "opening",
      aBeat().offeringFor(
        10,
        "ask",
        anOption("ask").requiring({ flag: "trusted" }).goingTo("dawn"),
        anOption("wait").setting("trusted").goingTo("opening"),
      ),
    )
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "timeout-option-can-lock",
      at: "beats.opening.decision.on_timeout",
      message:
        "The option picked on timeout, `ask`, has a requirement, so it could be locked when time runs out.",
      hint: "Pick an option without `requires`.",
    },
  ]);
});

test("the last route of a beat has no condition", () => {
  const draft = aStory()
    .withFlag("stayed")
    .withBeat("opening", aBeat().offering(anOption("stay").setting("stayed").goingTo("sorting")))
    .withBeat(
      "sorting",
      aBeat()
        .withoutLines()
        .routing({ when: { flag: "stayed" }, goes_to: "dawn" }),
    )
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "last-route-conditional",
      at: "beats.sorting.routes[0]",
      message:
        "The last route has a condition, so the beat has no way out when no condition holds.",
      hint: "End the routes with one that has only `goes_to`.",
    },
  ]);
});

test("only the last route of a beat has no condition", () => {
  const draft = aStory()
    .withBeat("opening", aBeat().routing({ goes_to: "dawn" }, { goes_to: "dawn" }))
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "route-after-the-last",
      at: "beats.opening.routes[0]",
      message: "This route has no condition, so the routes after it are never taken.",
      hint: "Only the last route goes without `when`.",
    },
  ]);
});

test("a meter starts within its bounds", () => {
  const draft = aStory().withMeter("minutes-lost", aMeter().between(0, 10).startingAt(12)).draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "meter-bounds",
      at: "meters.minutes-lost.starts_at",
      message: "The meter `minutes-lost` starts at 12, outside its bounds of 0 to 10.",
    },
  ]);
});

test("a meter's lowest level is below its highest", () => {
  const draft = aStory().withMeter("minutes-lost", aMeter().between(10, 0).startingAt(5)).draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "meter-bounds",
      at: "meters.minutes-lost.min",
      message: "The meter `minutes-lost` has a `min` of 10, which is not below its `max` of 0.",
    },
  ]);
});

test("a voice description is long enough to design a voice from", () => {
  const draft = aStory().withRole("narrator", aRole().narrating().sounding("Low voice")).draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "voice-description-length",
      at: "cast.narrator.voice",
      message:
        "The voice description is 9 characters long. A voice is designed from 20 to 1000 characters.",
      hint: "Say how the role sounds: age, accent, pace and temper.",
    },
  ]);
});

test("a story has at most one narrator", () => {
  const draft = aStory().withRole("chorus", aRole().narrating()).draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "several-narrators",
      at: "cast.chorus.narrates",
      message: "The story already has a narrator, `narrator`.",
    },
  ]);
});

test("a condition asks one question the format knows", () => {
  const draft = aStory()
    .withBeat(
      "opening",
      aBeat().saying("narrator", "You stayed.", { when: { remembers: "stayed" } }),
    )
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "bad-condition",
      at: "beats.opening.lines[0].when",
      message: "This is not a condition the format knows.",
      hint: "A condition is one of `flag`, `meter` with `at_least` or `at_most`, `not`, `all` or `any`.",
    },
  ]);
});

test("an effect makes one change the format knows", () => {
  const draft = aStory()
    .withBeat(
      "opening",
      aBeat().offering(
        anOption("stay")
          .with("effects", [{ remember: "stayed" }])
          .goingTo("dawn"),
      ),
    )
    .withBeat("dawn", aBeat())
    .draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "bad-effect",
      at: "beats.opening.decision.options[0].effects[0]",
      message: "This is not an effect the format knows.",
      hint: "An effect is one of `set`, `clear`, `raise` with `by`, or `lower` with `by`.",
    },
  ]);
});

test("every problem of a draft's shape is reported at once", () => {
  const draft = aStory().without("title").without("language").draft();

  const problems = problemsIn(draft);

  expect(problems).toEqual([
    {
      severity: "error",
      code: "missing",
      at: "title",
      message: "`title` is missing. It takes text.",
    },
    {
      severity: "error",
      code: "missing",
      at: "language",
      message: "`language` is missing. It takes a language code like `en`.",
    },
  ]);
});

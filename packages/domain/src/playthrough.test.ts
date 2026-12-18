import { expect, test } from "bun:test";
import { aBeat, aMeter, anOption, aRole, aStory } from "@apuntador/test-data";
import { Playthrough } from "./playthrough.ts";

test("a playthrough starts in the opening beat, with its lines", () => {
  const story = aStory()
    .withRole("maite", aRole().named("Maite"))
    .withBeat(
      "opening",
      aBeat()
        .saying("narrator", "The waiting room has been full since Tuesday.")
        .saying("maite", "Go faster.", { delivery: "not looking up" })
        .endingAs("Dawn"),
    )
    .build();

  const playthrough = Playthrough.start(story);

  expect(playthrough.moment).toEqual({
    lines: [
      {
        beat: "opening",
        index: 0,
        role: "narrator",
        text: "The waiting room has been full since Tuesday.",
      },
      { beat: "opening", index: 1, role: "maite", text: "Go faster.", delivery: "not looking up" },
    ],
    leadsTo: { kind: "ending", beat: "opening", title: "Dawn" },
  });
});

test("a moment runs on through beats that go to another, up to the next decision", () => {
  const story = aStory()
    .withBeat("opening", aBeat().saying("narrator", "It is four.").goingTo("ward"))
    .withBeat(
      "ward",
      aBeat()
        .saying("narrator", "The ward is quiet.")
        .offering(anOption("wait").labelled("Wait.").goingTo("dawn")),
    )
    .withBeat("dawn", aBeat())
    .build();

  const playthrough = Playthrough.start(story);

  expect(playthrough.moment).toEqual({
    lines: [
      { beat: "opening", index: 0, role: "narrator", text: "It is four." },
      { beat: "ward", index: 0, role: "narrator", text: "The ward is quiet." },
    ],
    leadsTo: {
      kind: "decision",
      beat: "ward",
      options: [{ id: "wait", label: "Wait.", isLocked: false }],
    },
  });
});

test("picking an option goes to its beat", () => {
  const story = aStory()
    .withBeat("opening", aBeat().offering(anOption("wait").goingTo("dawn")))
    .withBeat("dawn", aBeat().saying("narrator", "The sun comes up.").endingAs("Dawn"))
    .build();

  const picking = Playthrough.start(story).pick("wait");

  expect(picking).toMatchObject({
    kind: "picked",
    playthrough: {
      moment: {
        lines: [{ beat: "dawn", index: 0, role: "narrator", text: "The sun comes up." }],
        leadsTo: { kind: "ending", beat: "dawn", title: "Dawn" },
      },
    },
  });
});

test("picking an option makes its effects on the memory", () => {
  const story = aStory()
    .withFlag("stayed")
    .withMeter("minutes-lost", aMeter().between(0, 30).startingAt(0))
    .withBeat(
      "opening",
      aBeat().offering(
        anOption("stay").setting("stayed").raising("minutes-lost", 4).goingTo("dawn"),
      ),
    )
    .withBeat("dawn", aBeat())
    .build();

  const picking = Playthrough.start(story).pick("stay");

  expect(picking).toMatchObject({
    kind: "picked",
    playthrough: { memory: { flagsSet: ["stayed"], levels: { "minutes-lost": 4 } } },
  });
});

test("picking an option tells what it changed", () => {
  const story = aStory()
    .withFlag("stayed", "You stayed with her.")
    .withMeter("minutes-lost", aMeter().labelled("Minutes lost").between(0, 30).startingAt(2))
    .withBeat(
      "opening",
      aBeat().offering(
        anOption("stay").setting("stayed").raising("minutes-lost", 4).goingTo("dawn"),
      ),
    )
    .withBeat("dawn", aBeat())
    .build();

  const picking = Playthrough.start(story).pick("stay");

  expect(picking).toMatchObject({
    kind: "picked",
    playthrough: {
      consequences: [
        { kind: "flag-set", flag: { id: "stayed", label: "You stayed with her." } },
        {
          kind: "meter-moved",
          meter: { id: "minutes-lost", label: "Minutes lost", startsAt: 2, min: 0, max: 30 },
          from: 2,
          to: 6,
        },
      ],
    },
  });
});

test("an effect that changes nothing is not told as a consequence", () => {
  const story = aStory()
    .withMeter("minutes-lost", aMeter().between(0, 30).startingAt(30))
    .withBeat(
      "opening",
      aBeat().offering(anOption("stay").raising("minutes-lost", 4).goingTo("dawn")),
    )
    .withBeat("dawn", aBeat())
    .build();

  const picking = Playthrough.start(story).pick("stay");

  expect(picking).toMatchObject({ kind: "picked", playthrough: { consequences: [] } });
});

test("a conditional line is said when its condition holds", () => {
  const story = aStory()
    .withFlag("stayed")
    .withBeat(
      "opening",
      aBeat().offering(
        anOption("stay").setting("stayed").goingTo("dawn"),
        anOption("leave").goingTo("dawn"),
      ),
    )
    .withBeat(
      "dawn",
      aBeat()
        .saying("narrator", "She remembers that you stayed.", { when: { flag: "stayed" } })
        .saying("narrator", "The sun comes up."),
    )
    .build();

  const picking = Playthrough.start(story).pick("stay");

  expect(picking).toMatchObject({
    kind: "picked",
    playthrough: {
      moment: {
        lines: [
          { beat: "dawn", index: 0, role: "narrator", text: "She remembers that you stayed." },
          { beat: "dawn", index: 1, role: "narrator", text: "The sun comes up." },
        ],
      },
    },
  });
});

test("a conditional line is left out when its condition doesn't hold, and the others keep their place", () => {
  const story = aStory()
    .withFlag("stayed")
    .withBeat(
      "opening",
      aBeat().offering(
        anOption("stay").setting("stayed").goingTo("dawn"),
        anOption("leave").goingTo("dawn"),
      ),
    )
    .withBeat(
      "dawn",
      aBeat()
        .saying("narrator", "She remembers that you stayed.", { when: { flag: "stayed" } })
        .saying("narrator", "The sun comes up."),
    )
    .build();

  const picking = Playthrough.start(story).pick("leave");

  expect(picking).toMatchObject({
    kind: "picked",
    playthrough: {
      moment: { lines: [{ beat: "dawn", index: 1, role: "narrator", text: "The sun comes up." }] },
    },
  });
});

test("an option whose requirement doesn't hold is offered locked", () => {
  const story = aStory()
    .withFlag("trusted")
    .withBeat(
      "opening",
      aBeat().offering(
        anOption("earn-trust").labelled("Tell her.").setting("trusted").goingTo("opening"),
        anOption("ask").labelled("Ask her.").requiring({ flag: "trusted" }).goingTo("dawn"),
      ),
    )
    .withBeat("dawn", aBeat())
    .build();

  const playthrough = Playthrough.start(story);

  expect(playthrough.moment.leadsTo).toEqual({
    kind: "decision",
    beat: "opening",
    options: [
      { id: "earn-trust", label: "Tell her.", isLocked: false },
      { id: "ask", label: "Ask her.", isLocked: true },
    ],
  });
});

test("an option is unlocked once its requirement holds", () => {
  const story = aStory()
    .withFlag("trusted")
    .withBeat(
      "opening",
      aBeat().offering(
        anOption("earn-trust").labelled("Tell her.").setting("trusted").goingTo("opening"),
        anOption("ask").labelled("Ask her.").requiring({ flag: "trusted" }).goingTo("dawn"),
      ),
    )
    .withBeat("dawn", aBeat())
    .build();

  const picking = Playthrough.start(story).pick("earn-trust");

  expect(picking).toMatchObject({
    kind: "picked",
    playthrough: {
      moment: {
        leadsTo: {
          options: [
            { id: "earn-trust", label: "Tell her.", isLocked: false },
            { id: "ask", label: "Ask her.", isLocked: false },
          ],
        },
      },
    },
  });
});

test("a locked option can't be picked", () => {
  const story = aStory()
    .withFlag("trusted")
    .withBeat(
      "opening",
      aBeat().offering(
        anOption("earn-trust").setting("trusted").goingTo("opening"),
        anOption("ask").requiring({ flag: "trusted" }).goingTo("dawn"),
      ),
    )
    .withBeat("dawn", aBeat())
    .build();

  const picking = Playthrough.start(story).pick("ask");

  expect(picking).toEqual({ kind: "refused", refusal: { reason: "locked" } });
});

test("an option the decision doesn't offer can't be picked", () => {
  const story = aStory()
    .withBeat(
      "opening",
      aBeat().offering(anOption("wait").goingTo("dawn"), anOption("leave").goingTo("dawn")),
    )
    .withBeat("dawn", aBeat())
    .build();

  const picking = Playthrough.start(story).pick("run");

  expect(picking).toEqual({
    kind: "refused",
    refusal: { reason: "not-offered", offered: ["wait", "leave"] },
  });
});

test("nothing can be picked once the story has ended", () => {
  const story = aStory().withBeat("opening", aBeat().endingAs("Dawn")).build();

  const picking = Playthrough.start(story).pick("wait");

  expect(picking).toEqual({ kind: "refused", refusal: { reason: "the-story-has-ended" } });
});

test("a beat with routes takes the first whose condition holds", () => {
  const story = aStory()
    .withFlag("stayed")
    .withBeat(
      "opening",
      aBeat().offering(
        anOption("stay").setting("stayed").goingTo("sorting"),
        anOption("leave").goingTo("sorting"),
      ),
    )
    .withBeat(
      "sorting",
      aBeat()
        .withoutLines()
        .routing({ when: { flag: "stayed" }, goes_to: "together" }, { goes_to: "alone" }),
    )
    .withBeat("together", aBeat().endingAs("Together"))
    .withBeat("alone", aBeat().endingAs("Alone"))
    .build();

  const picking = Playthrough.start(story).pick("stay");

  expect(picking).toMatchObject({
    kind: "picked",
    playthrough: { moment: { leadsTo: { kind: "ending", beat: "together", title: "Together" } } },
  });
});

test("a beat with routes takes its last one when no condition holds", () => {
  const story = aStory()
    .withFlag("stayed")
    .withBeat(
      "opening",
      aBeat().offering(
        anOption("stay").setting("stayed").goingTo("sorting"),
        anOption("leave").goingTo("sorting"),
      ),
    )
    .withBeat(
      "sorting",
      aBeat()
        .withoutLines()
        .routing({ when: { flag: "stayed" }, goes_to: "together" }, { goes_to: "alone" }),
    )
    .withBeat("together", aBeat().endingAs("Together"))
    .withBeat("alone", aBeat().endingAs("Alone"))
    .build();

  const picking = Playthrough.start(story).pick("leave");

  expect(picking).toMatchObject({
    kind: "picked",
    playthrough: { moment: { leadsTo: { kind: "ending", beat: "alone", title: "Alone" } } },
  });
});

test("a timed decision carries its seconds and the option picked when they run out", () => {
  const story = aStory()
    .withBeat(
      "opening",
      aBeat().offeringFor(
        12,
        "wait",
        anOption("wait").labelled("Wait.").goingTo("dawn"),
        anOption("act").labelled("Act.").goingTo("dawn"),
      ),
    )
    .withBeat("dawn", aBeat())
    .build();

  const playthrough = Playthrough.start(story);

  expect(playthrough.moment.leadsTo).toEqual({
    kind: "decision",
    beat: "opening",
    options: [
      { id: "wait", label: "Wait.", isLocked: false },
      { id: "act", label: "Act.", isLocked: false },
    ],
    timer: { seconds: 12, timeoutOption: "wait" },
  });
});

test("a playthrough keeps the options picked and the beats passed, in order", () => {
  const story = aStory()
    .withBeat("opening", aBeat().offering(anOption("go-in").goingTo("corridor")))
    .withBeat("corridor", aBeat().goingTo("ward"))
    .withBeat("ward", aBeat().offering(anOption("wait").goingTo("dawn")))
    .withBeat("dawn", aBeat())
    .build();

  const picking = Playthrough.start(story).pick("go-in");

  expect(picking).toMatchObject({
    kind: "picked",
    playthrough: {
      picks: [{ beat: "opening", option: "go-in" }],
      beatsPassed: ["opening", "corridor", "ward"],
    },
  });
});

test("picking from a playthrough leaves it as it was", () => {
  const story = aStory()
    .withBeat("opening", aBeat().offering(anOption("wait").goingTo("dawn")))
    .withBeat("dawn", aBeat())
    .build();
  const atTheOpening = Playthrough.start(story);

  atTheOpening.pick("wait");

  expect(atTheOpening).toMatchObject({ picks: [], beatsPassed: ["opening"] });
});

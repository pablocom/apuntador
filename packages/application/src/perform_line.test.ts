import { expect, test } from "bun:test";
import { aBeat, aRole, aStory } from "@apuntador/test-data";
import {
  audioOf,
  FakeVoices,
  InMemoryCastings,
  InMemoryLibrary,
  InMemoryRecordings,
} from "./fakes.ts";
import { PerformLine } from "./perform_line.ts";

function aStoryWhereMaiteSpeaks() {
  return aStory()
    .withId("night-shift")
    .toldIn("en")
    .withRole("maite", aRole().named("Maite"))
    .withBeat(
      "opening",
      aBeat()
        .saying("narrator", "It is four.")
        .saying("maite", "Go faster.", { delivery: "not looking up" }),
    );
}

function aStage() {
  return {
    library: new InMemoryLibrary().holding("night-shift", aStoryWhereMaiteSpeaks().draft()),
    castings: new InMemoryCastings().with("night-shift", "maite", "voice-of-maite"),
    recordings: new InMemoryRecordings(),
    voices: new FakeVoices(),
  };
}

test("a line is performed by the voice cast for its role, with its delivery, in the story's language", async () => {
  const stage = aStage();

  const performed = await new PerformLine(stage).handle({
    story: "night-shift",
    beat: "opening",
    line: 1,
  });

  expect(performed).toEqual({
    kind: "performed",
    recording: {
      audio: audioOf("voice-of-maite says in en (not looking up): Go faster."),
      mediaType: "audio/mpeg",
    },
  });
});

test("a line performed once is not performed again", async () => {
  const stage = aStage();
  const performLine = new PerformLine(stage);
  await performLine.handle({ story: "night-shift", beat: "opening", line: 1 });

  await performLine.handle({ story: "night-shift", beat: "opening", line: 1 });

  expect(stage.voices.performances).toEqual([
    { voice: "voice-of-maite", text: "Go faster.", delivery: "not looking up", language: "en" },
  ]);
});

test("a line asked for twice at once is performed once, and both get its recording", async () => {
  const stage = aStage();
  stage.voices.holdingPerformancesBack();
  const performLine = new PerformLine(stage);

  const first = performLine.handle({ story: "night-shift", beat: "opening", line: 1 });
  const second = performLine.handle({ story: "night-shift", beat: "opening", line: 1 });
  await Bun.sleep(5);
  stage.voices.lettingPerformancesGo();
  const kinds = [(await first).kind, (await second).kind, stage.voices.performances.length];

  expect(kinds).toEqual(["performed", "performed", 1]);
});

test("a line whose role has no voice yet is not performed", async () => {
  const stage = aStage();

  const performed = await new PerformLine(stage).handle({
    story: "night-shift",
    beat: "opening",
    line: 0,
  });

  expect(performed).toEqual({ kind: "role-not-cast", role: "narrator" });
});

test("a line the beat doesn't have is not found", async () => {
  const stage = aStage();

  const performed = await new PerformLine(stage).handle({
    story: "night-shift",
    beat: "opening",
    line: 7,
  });

  expect(performed).toEqual({ kind: "line-not-found" });
});

test("a line of a story the library doesn't hold is not found", async () => {
  const stage = aStage();

  const performed = await new PerformLine(stage).handle({
    story: "day-shift",
    beat: "opening",
    line: 0,
  });

  expect(performed).toEqual({ kind: "story-not-found" });
});

test("a line of a story with errors is not performed", async () => {
  const stage = {
    ...aStage(),
    library: new InMemoryLibrary().holding(
      "night-shift",
      aStoryWhereMaiteSpeaks().without("title").draft(),
    ),
  };

  const performed = await new PerformLine(stage).handle({
    story: "night-shift",
    beat: "opening",
    line: 1,
  });

  expect(performed).toEqual({ kind: "story-unplayable" });
});

test("when the voices fail, the line is not performed and the reason is passed on", async () => {
  const stage = aStage();
  stage.voices.failingWith("out-of-credits");

  const performed = await new PerformLine(stage).handle({
    story: "night-shift",
    beat: "opening",
    line: 1,
  });

  expect(performed).toEqual({
    kind: "voices-failed",
    reason: "out-of-credits",
    detail: "The fake voices failed.",
  });
});

test("a performance that failed is tried again the next time", async () => {
  const stage = aStage();
  const performLine = new PerformLine(stage);
  stage.voices.failingWith("too-many-requests");
  await performLine.handle({ story: "night-shift", beat: "opening", line: 1 });
  stage.voices.recovering();

  const performed = await performLine.handle({ story: "night-shift", beat: "opening", line: 1 });

  expect(performed).toMatchObject({ kind: "performed" });
});

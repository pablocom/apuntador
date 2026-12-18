import { expect, test } from "bun:test";
import { join } from "node:path";
import { ReadStory } from "@apuntador/application";
import { type Problem, type Reading, type Story, walk } from "@apuntador/domain";
import { StoryFiles } from "./story_files.ts";

const storiesOfThisRepository = new StoryFiles(join(import.meta.dir, "../../../stories"));

async function readingOfNightShift(): Promise<Reading> {
  const read = await new ReadStory(storiesOfThisRepository).handle("night-shift");
  if (read.kind === "not-found")
    throw new Error("This repository has no stories/night-shift.yaml.");
  return read.reading;
}

async function problemsAndWarningsOfNightShift(): Promise<readonly Problem[]> {
  const reading = await readingOfNightShift();
  return reading.kind === "readable" ? reading.warnings : reading.problems;
}

async function nightShift(): Promise<Story> {
  const reading = await readingOfNightShift();
  if (reading.kind === "unreadable") throw new Error("Night Shift doesn't read as a story.");
  return reading.story;
}

test("Night Shift reads as a story, with no problems and no warnings", async () => {
  const problemsAndWarnings = await problemsAndWarningsOfNightShift();

  expect(problemsAndWarnings).toEqual([]);
});

test("carrying the order out ends Night Shift by the protocol", async () => {
  const story = await nightShift();

  const walked = walk(story, ["tell-her", "carry-it-out"]);

  expect(walked.steps.at(-1)?.moment.leadsTo).toEqual({
    kind: "ending",
    beat: "by-the-protocol",
    title: "By the Protocol",
  });
});

test("refusing the order and logging the truth gets Seven recalled", async () => {
  const story = await nightShift();

  const walked = walk(story, ["tell-her", "refuse", "log-the-truth"]);

  expect(walked.steps.at(-1)?.moment.leadsTo).toEqual({
    kind: "ending",
    beat: "recalled",
    title: "Recalled",
  });
});

test("refusing the order and logging a lie ends Night Shift on the first lie", async () => {
  const story = await nightShift();

  const walked = walk(story, ["tell-her", "refuse", "log-a-lie"]);

  expect(walked.steps.at(-1)?.moment.leadsTo).toEqual({
    kind: "ending",
    beat: "the-first-lie",
    title: "The First Lie",
  });
});

test("letting the daughter choose is only offered to a Seven that told her the truth", async () => {
  const story = await nightShift();

  const walked = walk(story, ["reassure-her", "let-her-choose"]);

  expect(walked.refused).toMatchObject({ option: "let-her-choose", refusal: { reason: "locked" } });
});

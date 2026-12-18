import { expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { CastingFiles } from "./casting_files.ts";
import { anEmptyDirectory } from "./temporary_directory.ts";

test("a story nobody has cast has no voices", async () => {
  const directory = await anEmptyDirectory();

  const casting = await new CastingFiles(directory).of("night-shift");

  expect(casting).toEqual({});
});

test("a role keeps the voice it was cast with, even after a restart", async () => {
  const directory = await anEmptyDirectory();
  await new CastingFiles(directory).cast("night-shift", "maite", "voice-of-maite");

  const casting = await new CastingFiles(directory).of("night-shift");

  expect(casting).toEqual({ maite: "voice-of-maite" });
});

test("casting a role again replaces its voice and leaves the other roles theirs", async () => {
  const directory = await anEmptyDirectory();
  const castings = new CastingFiles(directory);
  await castings.cast("night-shift", "maite", "a-first-voice");
  await castings.cast("night-shift", "lucia", "voice-of-lucia");

  await castings.cast("night-shift", "maite", "a-better-voice");

  expect(await castings.of("night-shift")).toEqual({
    maite: "a-better-voice",
    lucia: "voice-of-lucia",
  });
});

test("roles cast at the same moment all keep their voices", async () => {
  const directory = await anEmptyDirectory();
  const castings = new CastingFiles(directory);

  await Promise.all([
    castings.cast("night-shift", "narrator", "voice-of-the-narrator"),
    castings.cast("night-shift", "maite", "voice-of-maite"),
    castings.cast("night-shift", "lucia", "voice-of-lucia"),
  ]);

  expect(await castings.of("night-shift")).toEqual({
    narrator: "voice-of-the-narrator",
    maite: "voice-of-maite",
    lucia: "voice-of-lucia",
  });
});

test("each story has its own casting", async () => {
  const directory = await anEmptyDirectory();
  const castings = new CastingFiles(directory);
  await castings.cast("night-shift", "maite", "voice-of-maite");

  const casting = await castings.of("day-shift");

  expect(casting).toEqual({});
});

test("a casting is never kept outside its directory, whatever the story is called", async () => {
  const directory = await anEmptyDirectory();
  const castings = new CastingFiles(join(directory, "casting"));

  await castings.cast("../night-shift", "maite", "voice-of-maite");

  expect(await readdir(directory)).toEqual(["casting"]);
});

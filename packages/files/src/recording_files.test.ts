import { expect, test } from "bun:test";
import { RecordingFiles } from "./recording_files.ts";
import { anEmptyDirectory } from "./temporary_directory.ts";

const goFaster = {
  voice: "voice-of-maite",
  text: "Go faster.",
  delivery: "not looking up",
  language: "en",
};

function aRecordingOf(spoken: string) {
  return { audio: new TextEncoder().encode(spoken), mediaType: "audio/mpeg" } as const;
}

test("a recording kept for a performance is found again, even after a restart", async () => {
  const directory = await anEmptyDirectory();
  await new RecordingFiles(directory).keep(goFaster, aRecordingOf("Maite, saying it"));

  const found = await new RecordingFiles(directory).find(goFaster);

  expect(found).toEqual(aRecordingOf("Maite, saying it"));
});

test("a performance never recorded is not found", async () => {
  const directory = await anEmptyDirectory();

  const found = await new RecordingFiles(directory).find(goFaster);

  expect(found).toEqual(undefined);
});

test("the same line in another voice is another recording", async () => {
  const directory = await anEmptyDirectory();
  const recordings = new RecordingFiles(directory);
  await recordings.keep(goFaster, aRecordingOf("Maite, saying it"));

  const found = await recordings.find({ ...goFaster, voice: "voice-of-lucia" });

  expect(found).toEqual(undefined);
});

test("the same line with another delivery is another recording", async () => {
  const directory = await anEmptyDirectory();
  const recordings = new RecordingFiles(directory);
  await recordings.keep(goFaster, aRecordingOf("Maite, saying it"));

  const found = await recordings.find({ ...goFaster, delivery: "shouting" });

  expect(found).toEqual(undefined);
});

test("the same line with no delivery is another recording", async () => {
  const directory = await anEmptyDirectory();
  const recordings = new RecordingFiles(directory);
  await recordings.keep(goFaster, aRecordingOf("Maite, saying it"));

  const found = await recordings.find({
    voice: "voice-of-maite",
    text: "Go faster.",
    language: "en",
  });

  expect(found).toEqual(undefined);
});

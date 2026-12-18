import { expect, test } from "bun:test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { StoryFiles } from "./story_files.ts";
import { anEmptyDirectory } from "./temporary_directory.ts";

test("the library holds a story for each YAML file, under the file's name", async () => {
  const directory = await anEmptyDirectory();
  await Bun.write(join(directory, "night-shift.yaml"), "title: Night Shift\n");
  await Bun.write(join(directory, "day-shift.yaml"), "title: Day Shift\n");
  await Bun.write(join(directory, "notes.txt"), "Not a story.\n");

  const storyIds = await new StoryFiles(directory).storyIds();

  expect(storyIds).toEqual(["day-shift", "night-shift"]);
});

test("a story file is read into the draft it holds", async () => {
  const directory = await anEmptyDirectory();
  await Bun.write(
    join(directory, "night-shift.yaml"),
    "title: Night Shift\ncast:\n  maite:\n    name: Maite\nbeats:\n  intake:\n    lines:\n      - role: maite\n        text: Go faster.\n",
  );

  const file = await new StoryFiles(directory).file("night-shift");

  expect(file).toEqual({
    kind: "draft",
    draft: {
      title: "Night Shift",
      cast: { maite: { name: "Maite" } },
      beats: { intake: { lines: [{ role: "maite", text: "Go faster." }] } },
    },
  });
});

test("a key written twice is a problem that says where it is", async () => {
  const directory = await anEmptyDirectory();
  await Bun.write(join(directory, "night-shift.yaml"), "title: Night Shift\ntitle: Day Shift\n");

  const file = await new StoryFiles(directory).file("night-shift");

  expect(file).toEqual({
    kind: "not-yaml",
    problem: {
      severity: "error",
      code: "not-yaml",
      at: "line 2, column 1",
      message: "The file is not valid YAML: Map keys must be unique.",
      hint: "Fix the YAML there, then check the story again.",
    },
  });
});

test("YAML that breaks off is a problem that says where it breaks", async () => {
  const directory = await anEmptyDirectory();
  await Bun.write(join(directory, "night-shift.yaml"), "title: 'Night Shift\n");

  const file = await new StoryFiles(directory).file("night-shift");

  expect(file).toEqual({
    kind: "not-yaml",
    problem: {
      severity: "error",
      code: "not-yaml",
      at: "line 2, column 1",
      message: "The file is not valid YAML: Missing closing 'quote.",
      hint: "Fix the YAML there, then check the story again.",
    },
  });
});

test("an alias to an anchor the file never sets is a problem", async () => {
  const directory = await anEmptyDirectory();
  await Bun.write(join(directory, "night-shift.yaml"), "title: *shift\n");

  const file = await new StoryFiles(directory).file("night-shift");

  expect(file).toEqual({
    kind: "not-yaml",
    problem: {
      severity: "error",
      code: "not-yaml",
      at: "the whole file",
      message:
        "The file is not valid YAML: Unresolved alias (the anchor must be set before the alias): shift.",
      hint: "Fix the YAML there, then check the story again.",
    },
  });
});

test("a story the directory has no file for is not held", async () => {
  const directory = await anEmptyDirectory();
  await Bun.write(join(directory, "night-shift.yaml"), "title: Night Shift\n");

  const file = await new StoryFiles(directory).file("day-shift");

  expect(file).toEqual(undefined);
});

test("a story id can't reach a file outside the library", async () => {
  const directory = await anEmptyDirectory();
  await mkdir(join(directory, "stories"));
  await Bun.write(join(directory, "private.yaml"), "title: Not for the library\n");

  const file = await new StoryFiles(join(directory, "stories")).file("../private");

  expect(file).toEqual(undefined);
});

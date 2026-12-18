import { expect, test } from "bun:test";
import { aStory } from "@apuntador/test-data";
import { InMemoryLibrary } from "./fakes.ts";
import { ReadStory } from "./read_story.ts";

test("a story the library holds is read from its draft, and the draft comes with it", async () => {
  const draft = aStory().withId("night-shift").titled("Night Shift").draft();
  const library = new InMemoryLibrary().holding("night-shift", draft);

  const read = await new ReadStory(library).handle("night-shift");

  expect(read).toMatchObject({
    kind: "read",
    draft,
    reading: { kind: "readable", story: { title: "Night Shift" } },
  });
});

test("a story with errors is read into its problems", async () => {
  const library = new InMemoryLibrary().holding("night-shift", aStory().without("title").draft());

  const read = await new ReadStory(library).handle("night-shift");

  expect(read).toMatchObject({
    kind: "read",
    reading: {
      kind: "unreadable",
      problems: [
        {
          severity: "error",
          code: "missing",
          at: "title",
          message: "`title` is missing. It takes text.",
        },
      ],
    },
  });
});

test("a file that is not YAML is read into the problem that says where it breaks", async () => {
  const library = new InMemoryLibrary().holdingAFileThatIsNotYaml("torn-page", {
    severity: "error",
    code: "not-yaml",
    at: "line 3, column 1",
    message: "The file is not YAML.",
  });

  const read = await new ReadStory(library).handle("torn-page");

  expect(read).toMatchObject({
    kind: "read",
    reading: {
      kind: "unreadable",
      problems: [
        {
          severity: "error",
          code: "not-yaml",
          at: "line 3, column 1",
          message: "The file is not YAML.",
        },
      ],
    },
  });
});

test("a story the library keeps under another id than its own is a problem", async () => {
  const library = new InMemoryLibrary().holding(
    "night-shift",
    aStory().withId("day-shift").draft(),
  );

  const read = await new ReadStory(library).handle("night-shift");

  expect(read).toMatchObject({
    kind: "read",
    reading: {
      kind: "unreadable",
      problems: [
        {
          severity: "error",
          code: "not-its-library-id",
          at: "id",
          message: "`id` is `day-shift`, but the library keeps this story as `night-shift`.",
          hint: "Give the story the id `night-shift`, or rename its file to `day-shift.yaml`.",
        },
      ],
    },
  });
});

test("a story the library doesn't hold is not found, and the ones it holds are named", async () => {
  const library = new InMemoryLibrary()
    .holding("night-shift", aStory().draft())
    .holding("day-shift", aStory().draft());

  const read = await new ReadStory(library).handle("nite-shift");

  expect(read).toEqual({ kind: "not-found", stories: ["night-shift", "day-shift"] });
});

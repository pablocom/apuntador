import { expect, test } from "bun:test";
import { aStory } from "@apuntador/test-data";
import { InMemoryLibrary } from "./fakes.ts";
import { ListStories } from "./list_stories.ts";

test("a playable story is listed with its title, synopsis and language", async () => {
  const library = new InMemoryLibrary().holding(
    "night-shift",
    aStory()
      .withId("night-shift")
      .titled("Night Shift")
      .withSynopsis("A triage unit is told to do what a nurse can't.")
      .toldIn("en")
      .draft(),
  );

  const stories = await new ListStories(library).handle();

  expect(stories).toEqual([
    {
      kind: "playable",
      id: "night-shift",
      title: "Night Shift",
      synopsis: "A triage unit is told to do what a nurse can't.",
      language: "en",
    },
  ]);
});

test("a story with errors is listed as unplayable, with how many it has", async () => {
  const library = new InMemoryLibrary().holding(
    "half-written",
    aStory().without("title").without("synopsis").draft(),
  );

  const stories = await new ListStories(library).handle();

  expect(stories).toEqual([{ kind: "unplayable", id: "half-written", errors: 2 }]);
});

test("a file that is not YAML is listed as unplayable, with one error", async () => {
  const library = new InMemoryLibrary().holdingAFileThatIsNotYaml("torn-page", {
    severity: "error",
    code: "not-yaml",
    at: "line 3, column 1",
    message: "The file is not YAML.",
  });

  const stories = await new ListStories(library).handle();

  expect(stories).toEqual([{ kind: "unplayable", id: "torn-page", errors: 1 }]);
});

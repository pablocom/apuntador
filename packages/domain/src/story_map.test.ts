import { expect, test } from "bun:test";
import { aBeat, anOption, aStory } from "@apuntador/test-data";
import { mapOf, shortestWaysToEndings, spokenCharactersOf } from "./story_map.ts";

function aStoryThatSortsItsEndings() {
  return aStory()
    .withFlag("stayed")
    .withBeat(
      "opening",
      aBeat()
        .saying("narrator", "Four.")
        .offering(
          anOption("stay").labelled("Stay.").setting("stayed").goingTo("sorting"),
          anOption("leave").labelled("Leave.").goingTo("sorting"),
        ),
    )
    .withBeat(
      "sorting",
      aBeat()
        .withoutLines()
        .routing({ when: { flag: "stayed" }, goes_to: "together" }, { goes_to: "alone" }),
    )
    .withBeat("together", aBeat().saying("narrator", "Stay.").endingAs("Together"))
    .withBeat("alone", aBeat().saying("narrator", "Go.").goingTo("street"))
    .withBeat("street", aBeat().saying("narrator", "Out.").endingAs("Alone"))
    .build();
}

test("a story map shows every beat, how many lines it has and how it ends", () => {
  const story = aStoryThatSortsItsEndings();

  const map = mapOf(story);

  expect(map.beats).toEqual([
    { id: "opening", lines: 1, endsIn: "decision" },
    { id: "sorting", lines: 0, endsIn: "routes" },
    { id: "together", lines: 1, endsIn: "ending", ending: "Together" },
    { id: "alone", lines: 1, endsIn: "continuation" },
    { id: "street", lines: 1, endsIn: "ending", ending: "Alone" },
  ]);
});

test("a story map shows every way from one beat to another, and whether it has a condition", () => {
  const story = aStoryThatSortsItsEndings();

  const map = mapOf(story);

  expect(map.ways).toEqual([
    {
      from: "opening",
      to: "sorting",
      by: "option",
      option: { id: "stay", label: "Stay." },
      isConditional: false,
    },
    {
      from: "opening",
      to: "sorting",
      by: "option",
      option: { id: "leave", label: "Leave." },
      isConditional: false,
    },
    { from: "sorting", to: "together", by: "route", isConditional: true },
    { from: "sorting", to: "alone", by: "route", isConditional: false },
    { from: "alone", to: "street", by: "continuation", isConditional: false },
  ]);
});

test("a story map says which beat the story opens with", () => {
  const story = aStory().openingWith("ward").withBeat("ward", aBeat().goingTo("opening")).build();

  const map = mapOf(story);

  expect(map.openingBeat).toEqual("ward");
});

test("an option with a requirement is a conditional way", () => {
  const story = aStory()
    .withFlag("trusted")
    .withBeat(
      "opening",
      aBeat().offering(
        anOption("tell").labelled("Tell her.").setting("trusted").goingTo("opening"),
        anOption("ask").labelled("Ask her.").requiring({ flag: "trusted" }).goingTo("dawn"),
      ),
    )
    .withBeat("dawn", aBeat())
    .build();

  const map = mapOf(story);

  expect(map.ways).toEqual([
    {
      from: "opening",
      to: "opening",
      by: "option",
      option: { id: "tell", label: "Tell her." },
      isConditional: false,
    },
    {
      from: "opening",
      to: "dawn",
      by: "option",
      option: { id: "ask", label: "Ask her." },
      isConditional: true,
    },
  ]);
});

test("the shortest way to each ending is the fewest picks that get there, with what is spoken on it", () => {
  const story = aStoryThatSortsItsEndings();

  const ways = shortestWaysToEndings(story);

  expect(ways).toEqual([
    { beat: "together", title: "Together", picks: ["stay"], spokenCharacters: 10 },
    { beat: "street", title: "Alone", picks: ["leave"], spokenCharacters: 12 },
  ]);
});

test("the spoken characters of a story are those of every line's text and delivery", () => {
  const story = aStory()
    .withBeat(
      "opening",
      aBeat().saying("narrator", "Go.", { delivery: "low" }).saying("narrator", "Stay."),
    )
    .build();

  const spokenCharacters = spokenCharactersOf(story);

  expect(spokenCharacters).toEqual(11);
});

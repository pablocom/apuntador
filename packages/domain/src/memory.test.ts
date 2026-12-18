import { expect, test } from "bun:test";
import { aMeter, aStory } from "@apuntador/test-data";
import { Memory } from "./memory.ts";

test("a memory starts with no flag set", () => {
  const story = aStory().withFlag("stayed").build();

  const memory = Memory.atTheOpeningOf(story);

  expect(memory.flagsSet).toEqual([]);
});

test("a memory starts with each meter where the story says", () => {
  const story = aStory().withMeter("minutes-lost", aMeter().between(0, 30).startingAt(4)).build();

  const memory = Memory.atTheOpeningOf(story);

  expect(memory.level("minutes-lost")).toEqual(4);
});

test("a flag an effect sets is set from then on", () => {
  const story = aStory().withFlag("stayed").build();

  const memory = Memory.atTheOpeningOf(story).after([{ kind: "set-flag", flag: "stayed" }]);

  expect(memory.flagsSet).toEqual(["stayed"]);
});

test("a flag an effect clears is no longer set", () => {
  const story = aStory().withFlag("stayed").build();
  const afterStaying = Memory.atTheOpeningOf(story).after([{ kind: "set-flag", flag: "stayed" }]);

  const memory = afterStaying.after([{ kind: "clear-flag", flag: "stayed" }]);

  expect(memory.flagsSet).toEqual([]);
});

test("an effect leaves the memory it started from as it was", () => {
  const story = aStory().withFlag("stayed").build();
  const atTheOpening = Memory.atTheOpeningOf(story);

  atTheOpening.after([{ kind: "set-flag", flag: "stayed" }]);

  expect(atTheOpening.flagsSet).toEqual([]);
});

test("raising a meter adds to its level", () => {
  const story = aStory().withMeter("minutes-lost", aMeter().between(0, 30).startingAt(4)).build();

  const memory = Memory.atTheOpeningOf(story).after([
    { kind: "raise-meter", meter: "minutes-lost", by: 5 },
  ]);

  expect(memory.level("minutes-lost")).toEqual(9);
});

test("a meter raised past its max stops there", () => {
  const story = aStory().withMeter("minutes-lost", aMeter().between(0, 30).startingAt(28)).build();

  const memory = Memory.atTheOpeningOf(story).after([
    { kind: "raise-meter", meter: "minutes-lost", by: 5 },
  ]);

  expect(memory.level("minutes-lost")).toEqual(30);
});

test("a meter lowered past its min stops there", () => {
  const story = aStory().withMeter("minutes-lost", aMeter().between(0, 30).startingAt(2)).build();

  const memory = Memory.atTheOpeningOf(story).after([
    { kind: "lower-meter", meter: "minutes-lost", by: 5 },
  ]);

  expect(memory.level("minutes-lost")).toEqual(0);
});

test("a condition on a flag holds once the flag is set", () => {
  const story = aStory().withFlag("stayed").build();
  const memory = Memory.atTheOpeningOf(story).after([{ kind: "set-flag", flag: "stayed" }]);

  const holds = memory.holds({ kind: "flag-is-set", flag: "stayed" });

  expect(holds).toEqual(true);
});

test("a condition on a flag doesn't hold while the flag isn't set", () => {
  const story = aStory().withFlag("stayed").build();
  const memory = Memory.atTheOpeningOf(story);

  const holds = memory.holds({ kind: "flag-is-set", flag: "stayed" });

  expect(holds).toEqual(false);
});

test("a meter is at least a level from that level up", () => {
  const story = aStory().withMeter("minutes-lost", aMeter().between(0, 30).startingAt(6)).build();
  const memory = Memory.atTheOpeningOf(story);

  const holds = [
    memory.holds({ kind: "meter-at-least", meter: "minutes-lost", level: 6 }),
    memory.holds({ kind: "meter-at-least", meter: "minutes-lost", level: 7 }),
  ];

  expect(holds).toEqual([true, false]);
});

test("a meter is at most a level from that level down", () => {
  const story = aStory().withMeter("minutes-lost", aMeter().between(0, 30).startingAt(6)).build();
  const memory = Memory.atTheOpeningOf(story);

  const holds = [
    memory.holds({ kind: "meter-at-most", meter: "minutes-lost", level: 6 }),
    memory.holds({ kind: "meter-at-most", meter: "minutes-lost", level: 5 }),
  ];

  expect(holds).toEqual([true, false]);
});

test("a condition turned round by not holds when the one inside doesn't", () => {
  const story = aStory().withFlag("stayed").build();
  const memory = Memory.atTheOpeningOf(story);

  const holds = memory.holds({ kind: "not", condition: { kind: "flag-is-set", flag: "stayed" } });

  expect(holds).toEqual(true);
});

test("all holds only when every condition inside does", () => {
  const story = aStory().withFlag("stayed").withFlag("spoke").build();
  const memory = Memory.atTheOpeningOf(story).after([{ kind: "set-flag", flag: "stayed" }]);

  const holds = memory.holds({
    kind: "all",
    conditions: [
      { kind: "flag-is-set", flag: "stayed" },
      { kind: "flag-is-set", flag: "spoke" },
    ],
  });

  expect(holds).toEqual(false);
});

test("any holds when one condition inside does", () => {
  const story = aStory().withFlag("stayed").withFlag("spoke").build();
  const memory = Memory.atTheOpeningOf(story).after([{ kind: "set-flag", flag: "stayed" }]);

  const holds = memory.holds({
    kind: "any",
    conditions: [
      { kind: "flag-is-set", flag: "stayed" },
      { kind: "flag-is-set", flag: "spoke" },
    ],
  });

  expect(holds).toEqual(true);
});

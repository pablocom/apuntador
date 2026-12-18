import { expect, test } from "bun:test";
import { readingTimeOf } from "./reading_time.ts";

test("a line with no voice stays up for a beat, plus the time it takes to read", () => {
  const milliseconds = readingTimeOf("Go faster.");

  expect(milliseconds).toEqual(1400);
});

test("a longer line stays up longer", () => {
  const milliseconds = readingTimeOf("It is four in the morning and the ward is full.");

  expect(milliseconds).toEqual(3620);
});

import type { Problem } from "../problem.ts";
import { Story } from "../story.ts";
import { checkPlay } from "./play.ts";
import { ProblemList } from "./problem_list.ts";
import { checkReferences } from "./references.ts";
import { readShape } from "./shape.ts";

export type Draft = unknown;

export type Reading =
  | { readonly kind: "readable"; readonly story: Story; readonly warnings: readonly Problem[] }
  | { readonly kind: "unreadable"; readonly problems: readonly Problem[] };

export function readStory(draft: Draft): Reading {
  const problems = new ProblemList();
  const parts = readShape(draft, problems);
  if (parts === undefined) return { kind: "unreadable", problems: problems.all };

  checkReferences(parts, problems);
  if (problems.hasErrors) return { kind: "unreadable", problems: problems.all };

  const story = new Story(parts);
  checkPlay(story, problems);
  if (problems.hasErrors) return { kind: "unreadable", problems: problems.all };

  return { kind: "readable", story, warnings: problems.all };
}

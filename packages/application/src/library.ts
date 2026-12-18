import type { Draft, Problem } from "@apuntador/domain";

export type StoryFile =
  | { readonly kind: "draft"; readonly draft: Draft }
  | { readonly kind: "not-yaml"; readonly problem: Problem };

export interface Library {
  storyIds(): Promise<readonly string[]>;
  file(storyId: string): Promise<StoryFile | undefined>;
}

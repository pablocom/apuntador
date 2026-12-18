import { type Draft, type Reading, readStory, type Story } from "@apuntador/domain";
import type { Library, StoryFile } from "./library.ts";

export type StoryRead =
  | { readonly kind: "read"; readonly draft: Draft; readonly reading: Reading }
  | { readonly kind: "not-found"; readonly stories: readonly string[] };

export type PlayableStory =
  | { readonly kind: "playable"; readonly story: Story }
  | { readonly kind: "story-not-found" }
  | { readonly kind: "story-unplayable" };

export function readingOf(file: StoryFile): Reading {
  if (file.kind === "not-yaml") return { kind: "unreadable", problems: [file.problem] };
  return readStory(file.draft);
}

function keptUnderItsOwnId(reading: Reading, libraryId: string): Reading {
  if (reading.kind === "unreadable" || reading.story.id === libraryId) return reading;
  const ownId = reading.story.id;
  return {
    kind: "unreadable",
    problems: [
      {
        severity: "error",
        code: "not-its-library-id",
        at: "id",
        message: `\`id\` is \`${ownId}\`, but the library keeps this story as \`${libraryId}\`.`,
        hint: `Give the story the id \`${libraryId}\`, or rename its file to \`${ownId}.yaml\`.`,
      },
    ],
  };
}

export class ReadStory {
  readonly #library: Library;

  constructor(library: Library) {
    this.#library = library;
  }

  async handle(storyId: string): Promise<StoryRead> {
    const file = await this.#library.file(storyId);
    if (file === undefined) return { kind: "not-found", stories: await this.#library.storyIds() };
    const draft = file.kind === "draft" ? file.draft : undefined;
    return { kind: "read", draft, reading: keptUnderItsOwnId(readingOf(file), storyId) };
  }

  async playable(storyId: string): Promise<PlayableStory> {
    const read = await this.handle(storyId);
    if (read.kind === "not-found") return { kind: "story-not-found" };
    if (read.reading.kind === "unreadable") return { kind: "story-unplayable" };
    return { kind: "playable", story: read.reading.story };
  }
}

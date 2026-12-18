import { isError } from "@apuntador/domain";
import type { Library } from "./library.ts";
import { ReadStory } from "./read_story.ts";

export type StoryListing =
  | {
      readonly kind: "playable";
      readonly id: string;
      readonly title: string;
      readonly synopsis: string;
      readonly language: string;
    }
  | { readonly kind: "unplayable"; readonly id: string; readonly errors: number };

export class ListStories {
  readonly #library: Library;
  readonly #readStory: ReadStory;

  constructor(library: Library) {
    this.#library = library;
    this.#readStory = new ReadStory(library);
  }

  async handle(): Promise<readonly StoryListing[]> {
    const storyIds = await this.#library.storyIds();
    const listings = await Promise.all(storyIds.map((id) => this.#listing(id)));
    return listings.flatMap((listing) => (listing === undefined ? [] : [listing]));
  }

  async #listing(id: string): Promise<StoryListing | undefined> {
    const read = await this.#readStory.handle(id);
    if (read.kind === "not-found") return undefined;
    if (read.reading.kind === "unreadable") {
      return { kind: "unplayable", id, errors: read.reading.problems.filter(isError).length };
    }
    const { title, synopsis, language } = read.reading.story;
    return { kind: "playable", id, title, synopsis, language };
  }
}

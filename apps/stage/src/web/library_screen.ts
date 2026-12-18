import type { StoryListing } from "@apuntador/application";
import { h, type Leave } from "./dom.ts";
import { explained } from "./problems_explained.ts";
import * as stage from "./stage_api.ts";

export function showLibrary(root: HTMLElement): Leave {
  let hasLeft = false;
  root.replaceChildren(h("p", { class: "waiting" }, "Opening the library…"));

  stage.stories().then(
    (stories) => hasLeft || root.replaceChildren(wordmark(), library(stories)),
    (failure) =>
      hasLeft || root.replaceChildren(wordmark(), h("p", { class: "problem" }, explained(failure))),
  );
  return () => {
    hasLeft = true;
  };
}

function wordmark(): HTMLElement {
  return h("p", { class: "wordmark" }, "Apuntador, a stage for stories you decide");
}

function library(stories: readonly StoryListing[]): HTMLElement {
  if (stories.length === 0) {
    return h(
      "p",
      { class: "empty-library" },
      "No stories yet. Write one to stories/<id>.yaml, or ask an agent to write it with the story tools.",
    );
  }
  return h("ul", { class: "library" }, ...stories.map((story) => h("li", {}, listed(story))));
}

function listed(story: StoryListing): HTMLElement {
  if (story.kind === "unplayable") {
    return h(
      "div",
      { class: "story-link is-unplayable" },
      h("span", { class: "story-link-title" }, story.id),
      h(
        "span",
        { class: "story-link-synopsis" },
        `This story has ${story.errors === 1 ? "an error" : `${story.errors} errors`}, so it can't be played. The story_check tool lists what to fix.`,
      ),
    );
  }
  return h(
    "a",
    { class: "story-link", href: `#/stories/${story.id}` },
    h("span", { class: "story-link-title" }, story.title),
    h("span", { class: "story-link-synopsis" }, story.synopsis),
  );
}

import type { Playthrough } from "@apuntador/domain";
import {
  type BeatLookedBackOn,
  beatsLookedBackOn,
  picksLookedBackOn,
} from "../player/looking_back.ts";
import { h } from "./dom.ts";

export function showEnding(root: HTMLElement, playthrough: Playthrough): void {
  const { story, moment } = playthrough;
  const beats = beatsLookedBackOn(playthrough);
  const title = moment.leadsTo.kind === "ending" ? moment.leadsTo.title : story.title;

  root.replaceChildren(
    h(
      "article",
      { class: "ending" },
      h("p", { class: "ending-of" }, `${story.title} ended as`),
      h("h1", { class: "ending-title" }, title),
      h("p", { class: "ending-count" }, howMuchWasSeen(beats)),
      h("ol", { class: "beat-map" }, ...beats.map(onTheMap)),
      h("h2", { class: "ending-heading" }, "What you picked"),
      h(
        "ol",
        { class: "ending-picks" },
        ...picksLookedBackOn(playthrough).map((label) => h("li", {}, label)),
      ),
      h(
        "p",
        { class: "ending-actions" },
        h(
          "a",
          { class: "begin", href: `#/stories/${story.id}/play?again=${Date.now()}` },
          "Play again",
        ),
        h("a", { class: "quiet-link", href: "#/" }, "All stories"),
      ),
    ),
  );
  root.scrollIntoView({ block: "start" });
}

function howMuchWasSeen(beats: readonly BeatLookedBackOn[]): string {
  const isEnding = (beat: BeatLookedBackOn) =>
    beat.kind === "seen" ? beat.ending !== undefined : beat.isEnding;
  const seen = beats.filter((beat) => beat.kind === "seen").length;
  const endings = beats.filter(isEnding).length;
  return `You saw ${seen} of its ${beats.length} beats, and one of its ${endings} endings. The blanks are what another playthrough would find.`;
}

function onTheMap(beat: BeatLookedBackOn): HTMLElement {
  if (beat.kind === "seen") {
    const isEnding = beat.ending !== undefined;
    return h("li", { class: `beat-seen ${isEnding ? "is-ending" : ""}` }, beat.ending ?? beat.id);
  }
  return h(
    "li",
    {
      class: `beat-unseen ${beat.isEnding ? "is-ending" : ""}`,
      "aria-label": beat.isEnding ? "An ending you didn't reach" : "A beat you didn't see",
    },
    beat.isEnding ? "?" : "",
  );
}

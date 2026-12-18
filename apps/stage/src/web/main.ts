import type { Leave } from "./dom.ts";
import { showLibrary } from "./library_screen.ts";
import { showPlay } from "./play_screen.ts";
import { showStory } from "./story_screen.ts";

const root = document.querySelector<HTMLElement>("#stage");
if (root === null) throw new Error("The page has no #stage to show the screens in.");

let leaveTheScreen: Leave = () => {};

function showTheScreenAskedFor(stageRoot: HTMLElement): void {
  leaveTheScreen();
  const [, storyId, isPlaying] = location.hash.match(/^#\/stories\/([^/?]+)(\/play)?/) ?? [];
  if (storyId === undefined) leaveTheScreen = showLibrary(stageRoot);
  else if (isPlaying === undefined) leaveTheScreen = showStory(stageRoot, storyId);
  else leaveTheScreen = showPlay(stageRoot, storyId);
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", () => showTheScreenAskedFor(root));
showTheScreenAskedFor(root);
